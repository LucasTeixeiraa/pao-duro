import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { SpendingEvent } from '../../domain/events/events';
import { colors, swatches } from '../../theme/colors';
import { fromCents, toCents } from '../../utils/currencyMath';
import { addDaysToDateString, formatDateOnlyBR, getTodayDateString } from '../../utils/formatters';
import { DateTimePickerModal } from '../DateTimePickerModal';
import { Button, Card, FieldRow, ModalSheet, MoneyField, TextField } from '../ui';
import { errorMessage, sheetStyles } from '../wallet/sheetStyles';

const DEFAULT_DAYS = 6;

interface EventFormSheetProps {
  visible: boolean;
  /** Em edição; null cria */
  event: SpendingEvent | null;
  onClose: () => void;
  onSaved?: (event: SpendingEvent) => void;
  /** A exclusão (com confirmação) fica com quem abriu a folha */
  onRequestDelete?: () => void;
}

export const EventFormSheet: React.FC<EventFormSheetProps> = ({
  visible,
  event,
  onClose,
  onSaved,
  onRequestDelete,
}) => {
  const { events, saveEvent, isPrivacyMode } = useFinancial();
  const [name, setName] = useState(event?.name ?? '');
  const [startDate, setStartDate] = useState(() => event?.startDate ?? getTodayDateString());
  const [endDate, setEndDate] = useState(
    () => event?.endDate ?? addDaysToDateString(getTodayDateString(), DEFAULT_DAYS)
  );
  const [cents, setCents] = useState(toCents(event?.budget ?? 0));
  const [picking, setPicking] = useState<'start' | 'end' | null>(null);
  const [saving, setSaving] = useState(false);

  const pickDate = (value: string) => {
    const day = value.slice(0, 10);
    if (picking === 'start') {
      setStartDate(day);
      if (day > endDate) setEndDate(day);
    } else {
      setEndDate(day);
      if (day < startDate) setStartDate(day);
    }
    setPicking(null);
  };

  const submit = async () => {
    setSaving(true);
    try {
      const saved = await saveEvent({
        id: event?.id,
        name,
        startDate,
        endDate,
        budget: cents > 0 ? fromCents(cents) : null,
        color: event?.color ?? swatches[(events.length + 1) % swatches.length],
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
      onSaved?.(saved);
    } catch (err) {
      Alert.alert('Não foi possível salvar', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ModalSheet
        visible={visible}
        onClose={onClose}
        title={event ? 'Editar viagem ou evento' : 'Nova viagem ou evento'}
        subtitle="Um orçamento separado do mês"
      >
        <View style={sheetStyles.form}>
          <TextField
            label="Nome"
            value={name}
            onChangeText={setName}
            placeholder="Ex.: Férias na praia, casamento"
            maxLength={40}
          />
          <Card variant="default" padding="none">
            <FieldRow
              label="Começa"
              value={formatDateOnlyBR(startDate)}
              icon="calendar-outline"
              color={colors.secondary}
              onPress={() => setPicking('start')}
              divider
            />
            <FieldRow
              label="Termina"
              value={formatDateOnlyBR(endDate)}
              icon="calendar-outline"
              color={colors.secondary}
              onPress={() => setPicking('end')}
            />
          </Card>
          <MoneyField
            label="Orçamento (opcional)"
            hint="Quanto pretende gastar ao todo. Zerado, o app só soma os gastos."
            cents={cents}
            onChangeCents={setCents}
            concealed={isPrivacyMode && cents > 0}
          />
          <Button
            label={event ? 'Salvar alterações' : 'Criar'}
            icon="checkmark"
            size="lg"
            fullWidth
            loading={saving}
            disabled={!name.trim() || saving}
            onPress={() => void submit()}
          />
          {event && onRequestDelete ? (
            <Button label="Excluir" icon="trash-outline" variant="ghostDanger" fullWidth onPress={onRequestDelete} />
          ) : null}
        </View>
      </ModalSheet>
      <DateTimePickerModal
        dateOnly
        visible={picking !== null}
        initialDateTime={`${picking === 'end' ? endDate : startDate}T12:00`}
        onClose={() => setPicking(null)}
        onConfirm={pickDate}
      />
    </>
  );
};
