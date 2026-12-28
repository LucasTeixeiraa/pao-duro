import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { monthlyAverages } from '../../domain/analysis/savingOpportunities';
import { getSavingsRates, getTrend } from '../../domain/analysis/trend';
import { AnalysisSource } from '../../hooks/useAnalysis';
import { colors } from '../../theme/colors';
import { fromCents } from '../../utils/currencyMath';
import { formatCurrency, formatMonthLongBR, formatPercentage, maskValue } from '../../utils/formatters';
import { Card, Chip, MoneyText } from '../ui';
import { analysisStyles as styles } from './analysisStyles';
import { ColumnChart } from './ColumnChart';

const MONTHS = 12;
const MAX_CATEGORIES = 6;
const INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const initialOf = (month: string) => INITIALS[Number(month.slice(5, 7)) - 1];
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Gasto mês a mês em 12 meses, no total ou numa categoria, com a média tracejada. */
export const SpendingTrendCard: React.FC<{ source: AnalysisSource }> = ({ source }) => {
  const { txs, monthKey, lastCompleteMonth } = source;
  const { isPrivacyMode } = useFinancial();
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [picked, setPicked] = useState<string | null>(null);
  const top = useMemo(() => monthlyAverages(txs, lastCompleteMonth).slice(0, MAX_CATEGORIES), [txs, lastCompleteMonth]);
  const months = useMemo(() => getTrend(txs, monthKey, MONTHS, categoryId), [txs, monthKey, categoryId]);

  // A média usa só meses encerrados com dados: o mês em andamento puxaria para baixo
  const closed = months.filter((m) => m.month <= lastCompleteMonth && m.expenseCents > 0);
  const average = closed.length ? Math.round(closed.reduce((sum, m) => sum + m.expenseCents, 0) / closed.length) : 0;
  const selected = months.find((m) => m.month === picked) ?? months[months.length - 1];

  return (
    <Card variant="default" style={styles.card}>
      <View>
        <Text style={styles.title}>Gasto em 12 meses</Text>
        <MoneyText value={fromCents(selected.expenseCents)} style={styles.headline} />
        <Text style={styles.caption}>
          {capitalize(formatMonthLongBR(selected.month, true))} · média <MoneyText value={fromCents(average)} /> (tracejada)
        </Text>
      </View>
      <ColumnChart
        columns={months.map((m) => ({
          key: m.month,
          label: initialOf(m.month),
          value: m.expenseCents,
          description: `${formatMonthLongBR(m.month, true)}: ${maskValue(formatCurrency(fromCents(m.expenseCents)), isPrivacyMode)}`,
        }))}
        selectedKey={selected.month}
        onSelect={setPicked}
        reference={average || undefined}
      />
      <View style={styles.chips}>
        <Chip label="Tudo" selected={!categoryId} onPress={() => setCategoryId(undefined)} color={colors.info} />
        {top.map((c) => (
          <Chip
            key={c.categoryId}
            label={c.categoryName}
            color={c.color}
            dot
            selected={c.categoryId === categoryId}
            onPress={() => setCategoryId(c.categoryId)}
          />
        ))}
      </View>
    </Card>
  );
};

/** Quanto da renda sobra, suavizado em 3 meses. */
export const SavingsRateCard: React.FC<{ source: AnalysisSource }> = ({ source }) => {
  const { txs, lastCompleteMonth } = source;
  const [picked, setPicked] = useState<string | null>(null);
  const rates = useMemo(() => getSavingsRates(txs, lastCompleteMonth, MONTHS), [txs, lastCompleteMonth]);
  if (rates.every((r) => r.pct === null)) return null;
  const selected = rates.find((r) => r.month === picked) ?? rates[rates.length - 1];
  const text = (pct: number | null) => (pct === null ? 'sem renda lançada' : formatPercentage(pct, 0));

  return (
    <Card variant="default" style={styles.card}>
      <View>
        <Text style={styles.title}>Quanto da renda sobra</Text>
        <Text style={styles.headline}>{text(selected.pct)}</Text>
        <Text style={styles.caption}>
          {capitalize(formatMonthLongBR(selected.month, true))} e os 2 meses antes, para o 13º e o IPVA não distorcerem.
        </Text>
      </View>
      <ColumnChart
        columns={rates.map((r) => ({
          key: r.month,
          label: initialOf(r.month),
          value: r.pct,
          description: `${formatMonthLongBR(r.month, true)}: ${text(r.pct)}`,
        }))}
        selectedKey={selected.month}
        onSelect={setPicked}
        colorOf={(value) => (value < 0 ? colors.expense : colors.income)}
      />
    </Card>
  );
};
