import React, { useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { FixedExpense } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { runWithPressLock } from '../../utils/pressLock';
import { RecurrencePicker } from '../launch/RecurrencePicker';
import { SettingsRow } from '../settings/SettingsRow';
import { Button, Card, Chip, Field, MoneyField, TextField } from '../ui';
import { ProvisionToggle } from './ProvisionToggle';

const DURATIONS = [3, 6, 12, 24, 36];

interface FixedExpenseFormProps {
  /** Valores iniciais: a fixa gravada ou o rascunho que voltou da escolha de categoria */
  expense: FixedExpense;
  onDone: () => void;
  /** Recebe o que já foi digitado, para nada se perder ao trocar de passo */
  onPickCategory: (draft: FixedExpense) => void;
  onRequestDelete: (expense: FixedExpense) => void;
}

/** Edição de uma fixa: valor, vencimento, recorrência, duração, pausa e exclusão. */
export const FixedExpenseForm: React.FC<FixedExpenseFormProps> = ({
  expense,
  onDone,
  onPickCategory,
  onRequestDelete,
}) => {
  const { updateFixedExpense, isPrivacyMode } = useFinancial();
  const [title, setTitle] = useState(expense.title);
  const [cents, setCents] = useState(toCents(expense.amount));
  const [dueDay, setDueDay] = useState(String(expense.dueDay));
  const [recurrence, setRecurrence] = useState(expense.recurrence);
  const [customInterval, setCustomInterval] = useState(expense.customIntervalMonths);
  const [durationMode, setDurationMode] = useState(expense.durationMode);
  const [durationMonths, setDurationMonths] = useState(expense.durationMonths ?? 6);
  const [active, setActive] = useState(expense.active);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);

  const day = parseInt(dueDay, 10);
  const validDay = day >= 1 && day <= 31;
  const canSave = cents > 0 && validDay && title.trim().length > 0 && !saving;

  const draft: FixedExpense = {
    ...expense,
    title: title.trim() || expense.title,
    amount: fromCents(cents),
    dueDay: validDay ? day : expense.dueDay,
    recurrence,
    customIntervalMonths: recurrence === 'personalizada' ? customInterval : undefined,
    durationMode,
    durationMonths: durationMode === 'meses' ? durationMonths : undefined,
    active,
  };

  const save = () =>
    runWithPressLock(lock, async () => {
      if (!canSave) return;
      setSaving(true);
      try {
        await updateFixedExpense(draft);
        onDone();
      } catch (err) {
        Alert.alert('Não foi possível salvar', err instanceof Error ? err.message : 'Tente novamente.');
      } finally {
        setSaving(false);
      }
    });

  return (
    <View style={styles.content}>
      <MoneyField label="Valor" cents={cents} onChangeCents={setCents} concealed={isPrivacyMode} />
      <TextField label="Nome" value={title} onChangeText={setTitle} maxLength={60} />
      <TextField
        label="Dia do vencimento"
        value={dueDay}
        onChangeText={(text) => setDueDay(text.replace(/\D/g, '').slice(0, 2))}
        keyboardType="number-pad"
        maxLength={2}
        selectTextOnFocus
        hint={validDay ? 'Em meses mais curtos, vale o último dia.' : 'Use um dia de 1 a 31.'}
      />
      <Field label="Repete">
        <RecurrencePicker
          value={{ recurrence, customIntervalMonths: customInterval }}
          onChange={(v) => {
            setRecurrence(v.recurrence);
            setCustomInterval(v.customIntervalMonths);
          }}
        />
      </Field>
      <Field label="Duração">
        <View style={styles.chips}>
          <Chip
            label="Até eu encerrar"
            color={colors.warning}
            selected={durationMode === 'indeterminada'}
            onPress={() => setDurationMode('indeterminada')}
          />
          {DURATIONS.map((months) => (
            <Chip
              key={months}
              label={`${months} meses`}
              color={colors.warning}
              selected={durationMode === 'meses' && durationMonths === months}
              onPress={() => {
                setDurationMode('meses');
                setDurationMonths(months);
              }}
            />
          ))}
        </View>
      </Field>
      <Card variant="default" padding="none">
        <SettingsRow
          icon="pricetag-outline"
          label="Categoria"
          description={[expense.categoryName, expense.subcategory].filter(Boolean).join(' · ')}
          color={expense.categoryColor}
          onPress={() => onPickCategory(draft)}
          divider
        />
        <SettingsRow
          icon={active ? 'play-circle-outline' : 'pause-circle-outline'}
          color={active ? colors.primary : colors.textMuted}
          label={active ? 'Ativa' : 'Pausada'}
          description={active ? 'Conta na previsão e nos lembretes' : 'Fora da previsão e dos lembretes'}
          switchValue={active}
          onSwitchChange={setActive}
        />
      </Card>
      {/* Fixa anual: juntar aos poucos numa caixinha */}
      <ProvisionToggle fixedExpense={expense} />
      <Button label="Salvar" icon="checkmark" size="lg" fullWidth loading={saving} disabled={!canSave} onPress={save} />
      <Button
        label="Remover das fixas"
        icon="trash-outline"
        variant="ghostDanger"
        fullWidth
        onPress={() => onRequestDelete(expense)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  content: { gap: spacing[7], paddingBottom: spacing[6] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] },
});
