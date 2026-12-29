import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { isWeb } from '../../constants/platform';
import { useFinancial } from '../../context/FinancialContext';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { FixedExpense } from '../../types';
import { addDaysToDateString, formatDateOnlyBR, getMonthRange } from '../../utils/formatters';
import {
  getIntervalMonths,
  getLaunchedFixedDates,
  getPendingDueDates,
  getSkipDates,
  getSkipsOf,
  isDueDateSkipped,
} from '../../utils/recurrence';
import { DateTimePickerModal } from '../DateTimePickerModal';
import { SettingsRow } from '../settings/SettingsRow';
import { Button, Card } from '../ui';

interface SkipFixedSectionProps {
  fixedExpense: FixedExpense;
  dueDate: string;
  onDone: () => void;
}

const count = (n: number) => `${n} ${n === 1 ? 'cobrança' : 'cobranças'}`;

/** Ignorar uma cobrança que não vai existir (férias, mês sem consulta), com volta. */
export const SkipFixedSection: React.FC<SkipFixedSectionProps> = ({ fixedExpense: fe, dueDate, onDone }) => {
  const { transactions, skipFixedExpenseDates, unskipFixedExpenseDates } = useFinancial();
  const [picking, setPicking] = useState(false);
  /** O que acabou de ser ignorado aqui: o Desfazer devolve exatamente isso */
  const [justSkipped, setJustSkipped] = useState<string[]>([]);
  const launched = useMemo(() => getLaunchedFixedDates(transactions), [transactions]);
  const skipped = isDueDateSkipped(fe, dueDate);
  // Só depois desta: uma atrasada antes dela não é "a próxima"
  const next = getPendingDueDates(fe, dueDate, addDaysToDateString(dueDate, 800), launched)[0];

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch (err) {
      Alert.alert('Não foi possível salvar', err instanceof Error ? err.message : 'Tente novamente.');
    }
  };
  const skip = (dates: string[]) =>
    run(async () => {
      await skipFixedExpenseDates(fe.id, dates);
      setJustSkipped(dates);
    });
  const undo = () =>
    run(async () => {
      await unskipFixedExpenseDates(fe.id, justSkipped.length > 0 ? justSkipped : getSkipsOf(fe, dueDate));
      setJustSkipped([]);
    });

  if (skipped) {
    return (
      <View style={styles.content}>
        <Text style={styles.done}>
          {justSkipped.length > 1 ? `${count(justSkipped.length)} ignoradas.` : 'Esta cobrança está ignorada.'}
          {next ? ` A próxima é em ${formatDateOnlyBR(next)}.` : ' Não há próxima cobrança.'}
        </Text>
        <View style={styles.actions}>
          <Button label="Desfazer" icon="arrow-undo" variant="secondary" onPress={undo} />
          <Button label="Pronto" icon="checkmark" onPress={onDone} />
        </View>
      </View>
    );
  }

  const monthDates = getSkipDates(fe, dueDate, getMonthRange(dueDate.slice(0, 7)).endDate, launched);
  const hasMoreInMonth = getIntervalMonths(fe) === null && monthDates.length > 1;

  return (
    <View style={styles.content}>
      <Text style={styles.hint}>
        {isWeb
          ? 'Sai das próximas contas e da previsão. Nada é lançado.'
          : 'Sai das próximas contas, da previsão, dos avisos e do widget. Nada é lançado.'}
      </Text>
      <Card variant="default" padding="none">
        <SettingsRow
          icon="play-skip-forward-outline"
          label="Só esta cobrança"
          description={`A que vence em ${formatDateOnlyBR(dueDate)}`}
          onPress={() => void skip([dueDate])}
          divider
        />
        {hasMoreInMonth ? (
          <SettingsRow
            icon="calendar-outline"
            label="Até o fim do mês"
            description={count(monthDates.length)}
            onPress={() => void skip(monthDates)}
            divider
          />
        ) : null}
        <SettingsRow
          icon="airplane-outline"
          label="Até uma data"
          description="Férias ou uma pausa: escolha o último dia sem cobrança"
          onPress={() => setPicking(true)}
        />
      </Card>
      <DateTimePickerModal
        dateOnly
        visible={picking}
        initialDateTime={`${dueDate}T12:00`}
        onClose={() => setPicking(false)}
        onConfirm={(value) => {
          setPicking(false);
          void skip(getSkipDates(fe, dueDate, value.slice(0, 10), launched));
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  content: { gap: spacing[6] },
  hint: { ...typography.text.caption, color: colors.textSecondary },
  done: { ...typography.text.body, color: colors.textPrimary },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[5] },
});
