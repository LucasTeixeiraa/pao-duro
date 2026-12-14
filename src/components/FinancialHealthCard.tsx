import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, withAlpha } from '../theme/colors';
import { DailySpendingTrend } from '../types';
import { formatPercentage } from '../utils/formatters';
import { MoneyText } from './ui';

interface FinancialHealthCardProps {
  trend: DailySpendingTrend;
  isPrivacyMode?: boolean;
  periodLabel?: string;
}

export const FinancialHealthCard: React.FC<FinancialHealthCardProps> = ({
  trend,
  isPrivacyMode = false,
  periodLabel,
}) => {
  const getScoreConfig = (score: DailySpendingTrend['healthScore']) => {
    switch (score) {
      case 'excelente':
        return {
          label: 'Excelente',
          color: colors.income,
          bg: withAlpha(colors.primary, 0.15),
          icon: 'shield-checkmark' as const,
          tip: 'Você está poupando mais de 30% da sua renda!',
        };
      case 'saudavel':
        return {
          label: 'Saudável',
          color: colors.accentBlue,
          bg: withAlpha(colors.info, 0.15),
          icon: 'trending-up' as const,
          tip: 'Seus gastos estão controlados e gerando economia.',
        };
      case 'atencao':
        return {
          label: 'Atenção',
          color: colors.accentYellow,
          bg: withAlpha(colors.warning, 0.15),
          icon: 'alert-circle' as const,
          tip: 'Margem de sobra reduzida. Fique atento a gastos supérfluos.',
        };
      case 'deficit':
      default:
        return {
          label: 'Déficit',
          color: colors.expense,
          bg: withAlpha(colors.danger, 0.15),
          icon: 'warning' as const,
          tip: 'As despesas deste período superaram as receitas.',
        };
    }
  };

  const config = getScoreConfig(trend.healthScore);
  const totalDays = trend.daysElapsed + trend.daysRemaining;
  const monthProgress = totalDays > 0 ? (trend.daysElapsed / totalDays) * 100 : 0;

  return (
    <View style={styles.card}>
      {/* Header com Score Badge */}
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={[styles.iconCircle, { backgroundColor: config.bg }]}>
            <Ionicons name={config.icon} size={18} color={config.color} />
          </View>
          <View>
            <Text style={styles.title}>Diagnóstico Financeiro</Text>
            <Text style={styles.subtitle}>
              {periodLabel
                ? `Ritmo de consumo (${periodLabel})`
                : 'Ritmo de consumo do período'}
            </Text>
          </View>
        </View>

        <View style={[styles.badge, { backgroundColor: config.bg }]}>
          <Text style={[styles.badgeText, { color: config.color }]}>
            {config.label}
          </Text>
        </View>
      </View>

      {/* Grid de 3 Métricas */}
      <View style={styles.metricsGrid}>
        {/* Taxa de Poupança */}
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>Taxa de Poupança</Text>
          <Text style={[styles.metricValue, { color: config.color }]}>
            {formatPercentage(trend.savingsRate, 2)}
          </Text>
          <Text style={styles.metricSub}>da receita guardada</Text>
        </View>

        {/* Média Diária */}
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>Gasto Médio Diário</Text>
          <MoneyText
            value={trend.averageDailyExpense}
            privacy={isPrivacyMode}
            style={[styles.metricValue, { color: colors.textPrimary }]}
          />
          <Text style={styles.metricSub}>por dia decorrido</Text>
        </View>

        {/* Projeção Final */}
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>Projeção de Gastos</Text>
          <MoneyText
            value={trend.projectedMonthlyExpense}
            privacy={isPrivacyMode}
            style={[styles.metricValue, { color: colors.accentYellow }]}
          />
          <Text style={styles.metricSub}>estimado no ritmo atual</Text>
        </View>
      </View>

      {/* Barra de Progresso Temporal do Mês */}
      <View style={styles.timeSection}>
        <View style={styles.timeLabelsRow}>
          <Text style={styles.timeText}>
            Dia {trend.daysElapsed} de {totalDays}
          </Text>
          <Text style={styles.timeRemainingText}>
            {trend.daysRemaining > 0
              ? `${trend.daysRemaining} dias restantes`
              : 'Mês encerrado'}
          </Text>
        </View>

        <View style={styles.track}>
          <View
            style={[
              styles.trackFill,
              {
                width: `${Math.min(monthProgress, 100)}%`,
                backgroundColor: colors.primaryLight,
              },
            ]}
          />
        </View>
      </View>

      {/* Dica de Diagnóstico */}
      <View style={styles.tipBox}>
        <Ionicons name="information-circle-outline" size={15} color={colors.textSecondary} />
        <Text style={styles.tipText}>{config.tip}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 11,
    color: colors.textMuted,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  metricBox: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  metricLabel: {
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
    textAlign: 'center',
  },
  metricSub: {
    fontSize: 9,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  timeSection: {
    marginBottom: 12,
  },
  timeLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  timeText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  timeRemainingText: {
    fontSize: 11,
    color: colors.textMuted,
  },
  track: {
    height: 6,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: 3,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 3,
  },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.pressed,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  tipText: {
    fontSize: 11,
    color: colors.textSecondary,
    flex: 1,
  },
});
