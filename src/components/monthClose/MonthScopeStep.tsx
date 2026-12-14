import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MonthCloseDay } from '../../domain/closures';
import { describeMonthCloseDay } from '../../hooks/useMonthCloseDay';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatDateOnlyBR, formatMonthYearBR } from '../../utils/formatters';
import { Card, Chip } from '../ui';
import { MonthNotice } from './MonthNotice';

interface MonthScopeStepProps {
  monthKey: string;
  onChange: (monthKey: string) => void;
  /** Meses oferecidos, do mais recente ao mais antigo */
  months: string[];
  closedMonths: string[];
  closeDate: string;
  setting: MonthCloseDay;
  today: string;
}

/** Passo 1: escolher o mês a fechar (qualquer mês recente, a qualquer hora). */
export const MonthScopeStep: React.FC<MonthScopeStepProps> = ({
  monthKey,
  onChange,
  months,
  closedMonths,
  closeDate,
  setting,
  today,
}) => {
  const closed = new Set(closedMonths);
  const isOpenMonth = today < closeDate;

  return (
    <Card variant="default">
      <Text style={styles.title}>Qual mês você quer fechar?</Text>
      <View style={styles.chips}>
        {months.map((m) => (
          <Chip
            key={m}
            label={formatMonthYearBR(m)}
            icon={closed.has(m) ? 'lock-closed' : undefined}
            selected={m === monthKey}
            color={colors.income}
            onPress={() => onChange(m)}
          />
        ))}
      </View>
      <Text style={styles.caption}>
        Data de fechamento: {formatDateOnlyBR(closeDate)} ({describeMonthCloseDay(setting).toLowerCase()}). Mude o
        padrão em Ajustes › Fechamento do mês.
      </Text>
      {closed.has(monthKey) ? (
        <MonthNotice tone="info" text="Este mês já foi fechado. Na próxima etapa você vê o resumo e pode desfazer." />
      ) : isOpenMonth ? (
        <MonthNotice
          tone="warning"
          text="O mês ainda não chegou à data de fechamento. Lançamentos feitos depois com data neste mês não ficam marcados como fechados."
        />
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
    marginTop: spacing[6],
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
    marginTop: spacing[8],
    fontVariant: ['tabular-nums'],
  },
});
