import React, { useMemo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { findSavingOpportunities, monthlyAverages, SavingOpportunity } from '../../domain/analysis/savingOpportunities';
import { AnalysisSource } from '../../hooks/useAnalysis';
import { colors } from '../../theme/colors';
import { layout } from '../../theme/spacing';
import { fromCents } from '../../utils/currencyMath';
import { Card, EmptyState, MoneyText } from '../ui';
import { analysisStyles as styles } from './analysisStyles';
import { CategoryBubble } from './CategoryBubble';

interface SavingOpportunitiesCardProps {
  source: AnalysisSource;
  /** Abre o teto da categoria já com um valor sugerido */
  onCreateLimit: (categoryId: string, suggestedCents: number) => void;
}

const MAX_ROWS = 5;
/** Tetos redondos são mais fáceis de lembrar */
const ROUND_CENTS = 1000;

/** Onde economizar: o que subiu acima do mês típico, em reais por mês e por ano. */
export const SavingOpportunitiesCard: React.FC<SavingOpportunitiesCardProps> = ({ source, onCreateLimit }) => {
  const { txs, lastCompleteMonth } = source;
  const { items, totalCents, hasHistory } = useMemo(
    () => findSavingOpportunities(txs, lastCompleteMonth),
    [txs, lastCompleteMonth]
  );
  const averages = useMemo(() => monthlyAverages(txs, lastCompleteMonth), [txs, lastCompleteMonth]);

  const openLimit = (item: SavingOpportunity) => {
    const average = averages.find((a) => a.categoryId === item.categoryId)?.averageCents ?? item.recentCents;
    const target = Math.round((average - item.excessCents) / ROUND_CENTS) * ROUND_CENTS;
    onCreateLimit(item.categoryId, Math.max(ROUND_CENTS, target));
  };

  if (items.length === 0) {
    return (
      <Card variant="default">
        <EmptyState
          compact
          icon={hasHistory ? 'checkmark-circle-outline' : 'hourglass-outline'}
          title={hasHistory ? 'Nada fora do normal' : 'Ainda não dá para comparar'}
          description={
            hasHistory
              ? 'Nos 3 últimos meses completos, nenhum gasto ficou bem acima do seu mês típico.'
              : 'Com 6 meses de lançamentos, o que subir acima do seu normal aparece aqui.'
          }
        />
      </Card>
    );
  }

  return (
    <Card variant="default" style={styles.card}>
      <View>
        <Text style={styles.title}>Onde economizar</Text>
        <MoneyText value={fromCents(totalCents)} suffix="/mês" style={styles.headline} />
        <Text style={styles.caption}>
          acima do seu normal. Compara os 3 últimos meses completos com o seu mês típico, sem contar as fixas.
        </Text>
      </View>
      <View>
        {items.slice(0, MAX_ROWS).map((item) => (
          <TouchableOpacity
            key={`${item.categoryId}|${item.subcategory ?? ''}`}
            style={styles.row}
            onPress={() => openLimit(item)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityHint="Toque para criar um teto"
          >
            <CategoryBubble icon={item.icon} color={item.color} />
            <View style={styles.flex}>
              <Text style={styles.title} numberOfLines={1}>
                {item.subcategory ?? item.categoryName}
              </Text>
              <Text style={styles.caption} numberOfLines={1}>
                <MoneyText value={fromCents(item.recentCents)} /> · normal <MoneyText value={fromCents(item.typicalCents)} />
              </Text>
            </View>
            <View style={styles.right}>
              <MoneyText value={fromCents(item.excessCents)} prefix="+" style={styles.rowValue} />
              <MoneyText value={fromCents(item.yearlyCents)} suffix="/ano" style={styles.caption} />
            </View>
            <Ionicons name="chevron-forward" size={layout.iconSm} color={colors.textMuted} />
          </TouchableOpacity>
        ))}
      </View>
      <Text style={styles.muted}>Toque num gasto para criar um teto na categoria dele.</Text>
    </Card>
  );
};
