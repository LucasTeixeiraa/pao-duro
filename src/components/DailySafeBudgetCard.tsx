import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from '../theme/colors';
import { layout, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { DailySafeBudgetInfo } from '../types';
import { formatPercentage } from '../utils/formatters';
import { MoneyText } from './ui';

interface DailySafeBudgetCardProps {
  data: DailySafeBudgetInfo;
  isPrivacyMode?: boolean;
}

/** Quanto dá para gastar por dia até o fim do mês, com a divisão 50/30/20 do período. */
export const DailySafeBudgetCard: React.FC<DailySafeBudgetCardProps> = ({
  data,
  isPrivacyMode = false,
}) => {
  const hasRoom = data.dailySafeSpend > 0;
  const days = data.daysRemaining === 1 ? 'falta 1 dia' : `faltam ${data.daysRemaining} dias`;
  // A barra divide a renda: gastos (essenciais + desejos) e o que foi poupado
  const spentShare = 100 - data.savingsPct;
  const legend = [
    { key: 'essentials', color: colors.secondary, label: `Essenciais ${formatPercentage(data.essentialsPct, 0)}`, flex: (data.essentialsPct * spentShare) / 100 },
    { key: 'wants', color: colors.vault, label: `Desejos ${formatPercentage(data.wantsPct, 0)}`, flex: (data.wantsPct * spentShare) / 100 },
    { key: 'savings', color: colors.income, label: `Poupou ${formatPercentage(data.savingsPct, 0)} da renda`, flex: data.savingsPct },
  ];
  // Só desenha as fatias com valor; o resto fica como trilho vazio (sem renda, a barra fica vazia)
  const segments = legend.filter((item) => item.flex > 0).map((item) => ({ ...item, flex: Math.max(item.flex, 2) }));
  const rest = Math.max(0, 100 - segments.reduce((sum, item) => sum + item.flex, 0));

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.iconBox}>
          <Ionicons name="wallet-outline" size={layout.iconSm} color={colors.income} />
        </View>
        <Text style={styles.title}>Para gastar hoje</Text>
        <MoneyText
          value={data.dailySafeSpend}
          privacy={isPrivacyMode}
          style={[styles.value, { color: hasRoom ? colors.income : colors.danger }]}
          numberOfLines={1}
        />
      </View>

      <Text style={styles.caption}>
        {hasRoom
          ? `por dia até o fim do mês · ${days}`
          : `Sem folga: você já gastou a renda do mês · ${days}`}
      </Text>

      <View style={styles.bar}>
        {segments.map((item) => (
          <View key={item.key} style={[styles.barSegment, { flex: item.flex, backgroundColor: item.color }]} />
        ))}
        {rest > 0 ? <View style={[styles.barSegment, { flex: rest }]} /> : null}
      </View>

      <View style={styles.legend}>
        {legend.map((item) => (
          <View key={item.key} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: item.color }]} />
            <Text style={styles.legendText}>{item.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: layout.cardPadding,
    borderWidth: 1,
    borderColor: colors.borderGlass,
    gap: spacing[4],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  iconBox: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    backgroundColor: colors.incomeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
    flex: 1,
  },
  value: {
    ...typography.monetary.title,
    flexShrink: 0,
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  bar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: radius.sm,
    overflow: 'hidden',
    gap: 2,
    marginTop: spacing[2],
    backgroundColor: colors.surfaceElevated,
  },
  barSegment: {
    height: '100%',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing[6],
    rowGap: spacing[2],
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
});
