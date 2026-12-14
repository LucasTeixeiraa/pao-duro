import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MonthCloseSummary } from '../../domain/closures';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatMonthYearBR, formatPercentage } from '../../utils/formatters';
import { Card, CardDivider, MoneyText } from '../ui';

interface MonthCloseSummaryCardProps {
  summary: MonthCloseSummary;
  isPrivacyMode: boolean;
  /** Texto acima do resultado (ex.: "Prévia" ou "Mês fechado") */
  overline: string;
}

/** Resultado do mês: receitas, despesas, sobra e % guardado (respeita o modo privacidade). */
export const MonthCloseSummaryCard: React.FC<MonthCloseSummaryCardProps> = ({ summary, isPrivacyMode, overline }) => {
  const positive = summary.result >= 0;
  const tint = positive ? colors.income : colors.expense;

  return (
    <Card variant="highlight" accent={tint}>
      <Text style={styles.overline}>
        {overline} · {formatMonthYearBR(summary.monthKey)}
      </Text>
      <Text style={[styles.hero, { color: tint }]} numberOfLines={1} adjustsFontSizeToFit>
        {positive ? 'Sobrou ' : 'Faltou '}
        <MoneyText value={Math.abs(summary.result)} privacy={isPrivacyMode} />
      </Text>
      <Text style={styles.caption}>
        {summary.income > 0
          ? `${isPrivacyMode ? '••••' : formatPercentage(summary.savedPct, 2)} da receita ${positive ? 'ficou guardada' : 'em déficit'}`
          : 'Sem receitas lançadas no mês'}
      </Text>
      <CardDivider style={styles.divider} />
      <View style={styles.line}>
        <Text style={styles.label}>Receitas</Text>
        <MoneyText value={summary.income} privacy={isPrivacyMode} style={[styles.value, { color: colors.income }]} />
      </View>
      <View style={styles.line}>
        <Text style={styles.label}>Despesas</Text>
        <MoneyText value={summary.expense} privacy={isPrivacyMode} style={[styles.value, { color: colors.expense }]} />
      </View>
      <Text style={[styles.caption, styles.note]}>
        Ajustes de saldo e transferências entre contas não entram na conta.
      </Text>
    </Card>
  );
};

const styles = StyleSheet.create({
  overline: {
    ...typography.text.overline,
    color: colors.textSecondary,
  },
  hero: {
    ...typography.monetary.title,
    marginTop: spacing[2],
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    marginVertical: spacing[6],
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing[2],
  },
  label: {
    ...typography.text.body,
    color: colors.textSecondary,
  },
  value: {
    ...typography.monetary.body,
  },
  note: {
    marginTop: spacing[4],
  },
});
