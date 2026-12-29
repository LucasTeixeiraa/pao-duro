import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { findSavingOpportunities } from '../../domain/analysis/savingOpportunities';
import { useAnalysis } from '../../hooks/useAnalysis';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { fromCents } from '../../utils/currencyMath';
import { getCurrentMonthKey } from '../../utils/formatters';
import { Card, MoneyText } from '../ui';

/** Resumo de Análises › Economizar no Início. Só aparece quando algum gasto saiu do normal. */
export const SavingHighlightCard: React.FC = () => {
  const router = useRouter();
  const { txs, lastCompleteMonth } = useAnalysis(getCurrentMonthKey());
  const { items, totalCents } = useMemo(() => findSavingOpportunities(txs, lastCompleteMonth), [txs, lastCompleteMonth]);
  if (items.length === 0) return null;
  const names = items.slice(0, 2).map((i) => i.subcategory ?? i.categoryName);
  const others = items.length - names.length;

  return (
    <Card
      variant="default"
      onPress={() => router.push({ pathname: '/goals', params: { tab: 'analysis', at: String(Date.now()) } })}
      accessibilityLabel={`Onde economizar: ${names.join(' e ')} acima do seu normal`}
    >
      <View style={styles.row}>
        <View style={styles.icon}>
          <Ionicons name="bulb-outline" size={layout.iconMd} color={colors.info} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.title}>
            Dá para economizar <MoneyText value={fromCents(totalCents)} suffix="/mês" />
          </Text>
          <Text style={styles.caption} numberOfLines={2}>
            Acima do seu normal: {names.join(' e ')}
            {others > 0 ? ` e mais ${others}` : ''}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={layout.iconSm} color={colors.textMuted} />
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[6] },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(colors.info, 0.16),
  },
  texts: { flex: 1 },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
});
