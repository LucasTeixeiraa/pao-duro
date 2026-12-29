import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { forecastHeadline } from '../../domain/home/forecastHeadline';
import { useCashFlowProjection } from '../../hooks/useCashFlowProjection';
import { useMonthForecast } from '../../hooks/useMonthForecast';
import { colors, withAlpha } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatDayMonth } from '../../utils/billing';
import { fromCents } from '../../utils/currencyMath';
import { getTodayDateString } from '../../utils/formatters';
import { Card, CardDivider, MoneyText, SegmentedControl } from '../ui';
import { CashFlowDetail } from './CashFlowDetail';
import { MonthForecastDetail } from './MonthForecastDetail';

type Horizon = 'month' | 'days';
const HORIZONS = [
  { key: 'month', label: 'Fim do mês' },
  { key: 'days', label: 'Próximos 60 dias' },
] as const;

const TONES = { ok: colors.income, warn: colors.warning, bad: colors.expense };

/**
 * A única previsão do Início: uma frase, o resultado do mês e o dia mais apertado.
 * Toque para ver as contas do fim do mês ou o saldo dia a dia.
 */
export const ForecastCard: React.FC<{ isPrivacyMode: boolean }> = ({ isPrivacyMode }) => {
  const forecast = useMonthForecast();
  const cashFlow = useCashFlowProjection();
  const [expanded, setExpanded] = useState(false);
  const [horizon, setHorizon] = useState<Horizon>('month');
  const headline = forecastHeadline(forecast.risks, cashFlow.hasBalances ? cashFlow.firstNegativeDate : null);
  const tint = TONES[headline.tone];
  const lowestToday = cashFlow.lowest.date === getTodayDateString();

  return (
    <Card variant="default">
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`Previsão: ${headline.text}. Toque para ${expanded ? 'esconder' : 'ver'} o cálculo.`}
      >
        <View style={styles.header}>
          <View style={[styles.icon, { backgroundColor: withAlpha(tint, 0.16) }]}>
            <Ionicons name={headline.tone === 'ok' ? 'trending-up' : 'trending-down'} size={layout.iconMd} color={tint} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.overline}>Previsão</Text>
            <Text style={[styles.headline, { color: tint }]} numberOfLines={2}>
              {headline.text}
            </Text>
          </View>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={layout.iconSm} color={colors.textMuted} />
        </View>

        <View style={styles.metrics}>
          <View style={styles.flex}>
            <Text style={styles.caption}>Resultado do mês</Text>
            <MoneyText
              value={forecast.projectedResult}
              signed
              privacy={isPrivacyMode}
              style={[styles.value, { color: forecast.projectedResult >= 0 ? colors.income : colors.expense }]}
            />
          </View>
          <View style={styles.flex}>
            <Text style={styles.caption}>
              {!cashFlow.hasBalances
                ? 'Gastos previstos'
                : lowestToday
                  ? 'Menor saldo: o de hoje'
                  : `Menor saldo, em ${formatDayMonth(cashFlow.lowest.date)}`}
            </Text>
            <MoneyText
              value={cashFlow.hasBalances ? fromCents(cashFlow.lowest.balanceCents) : forecast.projectedExpense}
              privacy={isPrivacyMode}
              style={[styles.value, cashFlow.hasBalances && cashFlow.lowest.balanceCents < 0 && { color: colors.expense }]}
            />
          </View>
        </View>
      </TouchableOpacity>

      {expanded ? (
        <View style={styles.details}>
          <CardDivider />
          {cashFlow.hasBalances ? (
            <SegmentedControl options={HORIZONS} value={horizon} onChange={setHorizon} accessibilityLabel="Até quando prever" />
          ) : null}
          {cashFlow.hasBalances && horizon === 'days' ? (
            <CashFlowDetail data={cashFlow} isPrivacyMode={isPrivacyMode} />
          ) : (
            <MonthForecastDetail forecast={forecast} isPrivacyMode={isPrivacyMode} />
          )}
        </View>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing[6] },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  overline: { ...typography.text.overline, color: colors.textMuted },
  headline: { ...typography.text.cardTitle, marginTop: spacing[1] },
  metrics: { flexDirection: 'row', gap: spacing[6], marginTop: spacing[6] },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  value: { ...typography.monetary.subtitle, color: colors.textPrimary },
  details: { gap: spacing[6], marginTop: spacing[6] },
});
