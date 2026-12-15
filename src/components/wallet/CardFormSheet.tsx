import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { swatches } from '../../theme/colors';
import { CreditCard } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { Button, ColorSwatches, ModalSheet, MoneyField, TextField } from '../ui';
import { AccountChips } from './AccountChips';
import { errorMessage, sheetStyles } from './sheetStyles';

const clampDay = (text: string, fallback: number) =>
  Math.max(1, Math.min(31, parseInt(text, 10) || fallback));
const onlyDigits = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max);

interface CardFormSheetProps {
  visible: boolean;
  /** Cartão em edição; `null` cria um novo */
  card: CreditCard | null;
  onClose: () => void;
}

/** Criar ou editar um cartão de crédito. */
export const CardFormSheet: React.FC<CardFormSheetProps> = ({ visible, card, onClose }) => {
  const { activeAccounts, addCreditCard, updateCreditCard, isPrivacyMode } = useFinancial();
  const [name, setName] = useState(card?.name ?? '');
  const [lastDigits, setLastDigits] = useState(card?.lastDigits ?? '');
  const [limitCents, setLimitCents] = useState(toCents(card?.limit ?? 0));
  const [closingDay, setClosingDay] = useState(String(card?.closingDay ?? 25));
  const [dueDay, setDueDay] = useState(String(card?.dueDay ?? 5));
  const [accountId, setAccountId] = useState<string | undefined>(card?.accountId);
  const [color, setColor] = useState<string>(card?.color ?? swatches[0]);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Falta o nome', 'Dê um nome para o cartão (ex.: Nubank).');
      return;
    }
    if (limitCents <= 0) {
      Alert.alert('Falta o limite', 'Informe o limite total do cartão.');
      return;
    }
    const fields = {
      name: name.trim(),
      lastDigits: lastDigits.trim() || undefined,
      limit: fromCents(limitCents),
      closingDay: clampDay(closingDay, 25),
      dueDay: clampDay(dueDay, 5),
      color,
      accountId,
    };
    setSaving(true);
    try {
      if (card) {
        await updateCreditCard({ ...card, ...fields });
      } else {
        await addCreditCard({ ...fields, icon: 'card-outline', isActive: true });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível salvar o cartão', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={card ? 'Editar cartão' : 'Novo cartão de crédito'}
      subtitle={card ? card.name : 'As compras entram na fatura, não no saldo'}
    >
      <View style={sheetStyles.form}>
        <View style={sheetStyles.row}>
          <TextField
            label="Nome"
            value={name}
            onChangeText={setName}
            placeholder="Ex.: Nubank"
            maxLength={30}
            style={sheetStyles.flex}
          />
          <TextField
            label="Final (opcional)"
            value={lastDigits}
            onChangeText={(t) => setLastDigits(onlyDigits(t, 4))}
            placeholder="0000"
            keyboardType="number-pad"
            maxLength={4}
          />
        </View>
        <MoneyField
          label="Limite total"
          cents={limitCents}
          onChangeCents={setLimitCents}
          concealed={isPrivacyMode && !!card}
        />
        <View style={sheetStyles.row}>
          <TextField
            label="Dia do fechamento"
            value={closingDay}
            onChangeText={(t) => setClosingDay(onlyDigits(t, 2))}
            keyboardType="number-pad"
            maxLength={2}
            style={sheetStyles.flex}
          />
          <TextField
            label="Dia do vencimento"
            value={dueDay}
            onChangeText={(t) => setDueDay(onlyDigits(t, 2))}
            keyboardType="number-pad"
            maxLength={2}
            style={sheetStyles.flex}
          />
        </View>
        <AccountChips
          label="Conta que paga a fatura"
          hint="Vem selecionada ao pagar a fatura."
          accounts={activeAccounts}
          value={accountId}
          onChange={setAccountId}
          allowNone
        />
        <ColorSwatches value={color} onChange={setColor} />
        <Button
          label={card ? 'Salvar alterações' : 'Criar cartão'}
          icon="checkmark"
          size="lg"
          fullWidth
          loading={saving}
          onPress={() => void handleSave()}
        />
      </View>
    </ModalSheet>
  );
};
