import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { DailySafeBudgetInfo } from '../types';
import { formatPercentage } from '../utils/formatters';
import { MoneyText } from './ui';

interface DailySafeBudgetCardProps {
  data: DailySafeBudgetInfo;
  isPrivacyMode?: boolean;
  variant?: 'compact' | 'full';
}

export const DailySafeBudgetCard: React.FC<DailySafeBudgetCardProps> = ({
  data,
  isPrivacyMode = false,
  variant = 'compact',
}) => {
  const safeColor = data.dailySafeSpend > 0 ? colors.income : colors.danger;

  if (variant === 'compact') {
    return (
      <View style={styles.compactCard}>
        <View style={styles.compactHeader}>
          <View style={styles.compactIconBox}>
            <Ionicons name="wallet-outline" size={16} color={colors.income} />
          </View>
          <Text style={styles.compactTitle}>Para gastar hoje</Text>
        </View>

        <MoneyText
          value={data.dailySafeSpend}
          privacy={isPrivacyMode}
          style={[styles.compactValue, { color: safeColor }]}
          numberOfLines={1}
        />

        <Text style={styles.compactSubtitle} numberOfLines={1}>
          por dia · {data.daysRemaining === 1 ? 'falta 1 dia' : `faltam ${data.daysRemaining} dias`} no mês
        </Text>

        {/* Mini barra da renda: parte gasta (essenciais + desejos) e parte poupada */}
        <View style={styles.compactBarStack}>
          <View
            style={[
              styles.barSegment,
              {
                flex: Math.max((data.essentialsPct * (100 - data.savingsPct)) / 100, 2),
                backgroundColor: colors.secondary,
              },
            ]}
          />
          <View
            style={[
              styles.barSegment,
              {
                flex: Math.max((data.wantsPct * (100 - data.savingsPct)) / 100, 2),
                backgroundColor: colors.vault,
              },
            ]}
          />
          <View
            style={[
              styles.barSegment,
              {
                flex: Math.max(data.savingsPct, 2),
                backgroundColor: colors.income,
              },
            ]}
          />
        </View>

        <View style={styles.compactFooterRow}>
          <Text style={styles.compactFooterText}>
            Essenciais {formatPercentage(data.essentialsPct, 0)} · Desejos{' '}
            {formatPercentage(data.wantsPct, 0)} dos gastos · Poupou{' '}
            {formatPercentage(data.savingsPct, 0)} da renda
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      {/* Orçamento Diário Seguro */}
      <View style={styles.topRow}>
        <View style={styles.leftInfo}>
          <View style={styles.titleRow}>
            <Ionicons name="wallet-outline" size={16} color={colors.income} />
            <Text style={styles.title}>Disponível por Dia Hoje</Text>
          </View>
          <Text style={styles.subtitle}>
            Margem segura pelos próximos {data.daysRemaining}{' '}
            {data.daysRemaining === 1 ? 'dia do mês' : 'dias do mês'}
          </Text>
        </View>

        <View style={styles.amountBadge}>
          <MoneyText
            value={data.dailySafeSpend}
            privacy={isPrivacyMode}
            style={[styles.dailyValue, { color: safeColor }]}
          />
          <Text style={styles.perDayLabel}>/ dia</Text>
        </View>
      </View>

      <View style={styles.divider} />

      {/* Distribuição 50/30/20 do Período */}
      <View style={styles.ruleHeader}>
        <Text style={styles.ruleTitle}>Regra 50 / 30 / 20</Text>
        <Text style={styles.ruleHint}>Essenciais · Desejos · Poupança</Text>
      </View>

      <View style={styles.barStack}>
        <View
          style={[
            styles.barSegment,
            {
              flex: Math.max(data.essentialsPct, 2),
              backgroundColor: colors.secondary,
            },
          ]}
        />
        <View
          style={[
            styles.barSegment,
            {
              flex: Math.max(data.wantsPct, 2),
              backgroundColor: colors.vault,
            },
          ]}
        />
        <View
          style={[
            styles.barSegment,
            {
              flex: Math.max(data.savingsPct, 2),
              backgroundColor: colors.income,
            },
          ]}
        />
      </View>

      <View style={styles.ruleLegend}>
        <View style={styles.legendCol}>
          <View style={styles.legendTop}>
            <View
              style={[styles.dot, { backgroundColor: colors.secondary }]}
            />
            <Text style={styles.legendLabel}>Essenciais (50%)</Text>
          </View>
          <Text style={styles.legendPct}>{formatPercentage(data.essentialsPct, 0)}</Text>
          <MoneyText value={data.essentialsSpent} privacy={isPrivacyMode} style={styles.legendVal} />
        </View>

        <View style={styles.legendCol}>
          <View style={styles.legendTop}>
            <View
              style={[styles.dot, { backgroundColor: colors.vault }]}
            />
            <Text style={styles.legendLabel}>Desejos (30%)</Text>
          </View>
          <Text style={styles.legendPct}>{formatPercentage(data.wantsPct, 0)}</Text>
          <MoneyText value={data.wantsSpent} privacy={isPrivacyMode} style={styles.legendVal} />
        </View>

        <View style={styles.legendCol}>
          <View style={styles.legendTop}>
            <View style={[styles.dot, { backgroundColor: colors.income }]} />
            <Text style={styles.legendLabel}>Poupança (20%)</Text>
          </View>
          <Text style={styles.legendPct}>{formatPercentage(data.savingsPct, 0)}</Text>
          <MoneyText value={data.savingsAmount} privacy={isPrivacyMode} style={styles.legendVal} />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  compactCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderGlass,
    justifyContent: 'space-between',
    minHeight: 148,
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  compactIconBox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: colors.incomeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  compactValue: {
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginVertical: 4,
  },
  compactSubtitle: {
    fontSize: 10,
    color: colors.textMuted,
    marginBottom: 8,
  },
  compactBarStack: {
    flexDirection: 'row',
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    gap: 2,
    marginBottom: 6,
  },
  compactFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  compactFooterText: {
    fontSize: 9,
    color: colors.textMuted,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderGlass,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  leftInfo: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  amountBadge: {
    alignItems: 'flex-end',
  },
  dailyValue: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
  perDayLabel: {
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 14,
  },
  ruleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  ruleTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  ruleHint: {
    fontSize: 11,
    color: colors.textMuted,
  },
  barStack: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    gap: 2,
    marginBottom: 12,
  },
  barSegment: {
    height: '100%',
  },
  ruleLegend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  legendCol: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  legendTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 3,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendLabel: {
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '600',
    flexShrink: 1,
  },
  legendPct: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  legendVal: {
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
});
