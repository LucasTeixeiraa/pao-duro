import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { getCommitmentShare } from '../../domain/analysis/commitmentShare';
import { getTrend } from '../../domain/analysis/trend';
import { AnalysisSource } from '../../hooks/useAnalysis';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { fromCents } from '../../utils/currencyMath';
import { formatPercentage } from '../../utils/formatters';
import { Card, MoneyText, ProgressBar } from '../ui';
import { analysisStyles as styles } from './analysisStyles';

const MAX_ROWS = 5;
const INCOME_MONTHS = 3;

/** Fixas e assinaturas: quanto da renda já nasce comprometido e quanto cada uma custa por ano. */
export const CommitmentsCard: React.FC<{ source: AnalysisSource }> = ({ source }) => {
  const { fixedExpenses } = useFinancial();
  const { txs, lastCompleteMonth } = source;
  const share = useMemo(() => {
    const income = getTrend(txs, lastCompleteMonth, INCOME_MONTHS).reduce((sum, m) => sum + m.incomeCents, 0);
    return getCommitmentShare(fixedExpenses, Math.round(income / INCOME_MONTHS));
  }, [fixedExpenses, txs, lastCompleteMonth]);
  if (share.items.length === 0) return null;

  return (
    <Card variant="default" style={styles.card}>
      <View>
        <Text style={styles.title}>Já comprometido</Text>
        <MoneyText value={fromCents(share.monthlyCents)} suffix="/mês" style={styles.headline} />
        <Text style={styles.caption}>
          em despesas fixas
          {share.incomePct !== null ? `, ${formatPercentage(share.incomePct, 0)} da sua renda média` : ''}. No ano,{' '}
          <MoneyText value={fromCents(share.yearlyCents)} />.
        </Text>
      </View>
      {share.incomePct !== null ? (
        <ProgressBar progress={Math.min(100, share.incomePct)} color={colors.info} height={8} />
      ) : null}
      <View>
        {share.items.slice(0, MAX_ROWS).map((item) => (
          <View key={item.id} style={local.line}>
            <View style={[local.dot, { backgroundColor: item.color }]} />
            <Text style={[styles.caption, styles.flex]} numberOfLines={1}>
              {item.title}
            </Text>
            <MoneyText value={fromCents(item.yearlyCents)} suffix="/ano" style={styles.caption} />
          </View>
        ))}
      </View>
      {share.items.length > MAX_ROWS ? (
        <Text style={styles.muted}>E mais {share.items.length - MAX_ROWS} em Ajustes › Despesas fixas.</Text>
      ) : null}
    </Card>
  );
};

const local = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing[4], minHeight: 32 },
  dot: { width: 8, height: 8, borderRadius: radius.full },
});
