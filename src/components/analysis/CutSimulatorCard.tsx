import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { monthlyAverages, simulateCut } from '../../domain/analysis/savingOpportunities';
import { AnalysisSource } from '../../hooks/useAnalysis';
import { fromCents } from '../../utils/currencyMath';
import { Card, Chip, MoneyText, SegmentedControl } from '../ui';
import { analysisStyles as styles } from './analysisStyles';

const CUTS = [
  { key: '10', label: '10%' },
  { key: '20', label: '20%' },
  { key: '30', label: '30%' },
  { key: '50', label: '50%' },
] as const;
type Cut = (typeof CUTS)[number]['key'];
const MAX_CATEGORIES = 6;

/** "E se eu cortar?": quanto sobra por mês e por ano reduzindo uma categoria. */
export const CutSimulatorCard: React.FC<{ source: AnalysisSource }> = ({ source }) => {
  const { txs, lastCompleteMonth } = source;
  const averages = useMemo(
    () => monthlyAverages(txs, lastCompleteMonth).slice(0, MAX_CATEGORIES),
    [txs, lastCompleteMonth]
  );
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [cut, setCut] = useState<Cut>('20');
  const picked = averages.find((a) => a.categoryId === categoryId) ?? averages[0];
  if (!picked) return null;
  const saved = simulateCut(picked.averageCents, Number(cut));

  return (
    <Card variant="default" style={styles.card}>
      <Text style={styles.title}>E se eu cortar?</Text>
      <View style={styles.chips}>
        {averages.map((a) => (
          <Chip
            key={a.categoryId}
            label={a.categoryName}
            color={a.color}
            dot
            selected={a.categoryId === picked.categoryId}
            onPress={() => setCategoryId(a.categoryId)}
          />
        ))}
      </View>
      <SegmentedControl options={CUTS} value={cut} onChange={setCut} accessibilityLabel="Quanto cortar" />
      <View>
        <MoneyText value={fromCents(saved.yearlyCents)} suffix=" em um ano" style={styles.headline} />
        <Text style={styles.caption}>
          <MoneyText value={fromCents(saved.monthlyCents)} /> por mês a menos em {picked.categoryName}, que hoje custa em
          média <MoneyText value={fromCents(picked.averageCents)} />.
        </Text>
      </View>
    </Card>
  );
};
