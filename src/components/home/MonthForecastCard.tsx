import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, withAlpha } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { MonthForecast } from '../../utils/forecast';
import { Card, CardDivider, MoneyText } from '../ui';

interface MonthForecastCardProps {
  forecast: MonthForecast;
  isPrivacyMode: boolean;
}

/**
 * Previsão de fechamento do mês: resultado (receitas − despesas previstas),
 * saldo previsto nas contas e teto. Toque para ver de onde vem cada número.
 */
export const MonthForecastCard: React.FC<MonthForecastCardProps> = ({ forecast, isPrivacyMode }) => {
  const [expanded, setExpanded] = useState(false);

  const atRisk = forecast.risks.length > 0;
  const tint = atRisk ? colors.expense : colors.income;
  const headline = forecast.risks.includes('negative_cash')
    ? 'As contas devem fechar no vermelho'
    : forecast.risks.includes('negative_result')
      ? 'O mês deve fechar no negativo'
      : forecast.risks.includes('budget_overrun')
        ? 'Os gastos devem passar dos tetos'
        : 'O mês deve fechar no azul';

  const lines: { key: string; label: React.ReactNode; value: number }[] = [
    { key: 'soFar', label: 'Gasto até hoje', value: forecast.expenseSoFar },
    {
      key: 'pace',
      label: (
        <>
          Variáveis no ritmo atual (<MoneyText value={forecast.dailyVariablePace} suffix="/dia" privacy={isPrivacyMode} /> ×{' '}
          {forecast.daysLeft} {forecast.daysLeft === 1 ? 'dia' : 'dias'}, com hoje)
        </>
      ),
      value: forecast.projectedVariableRest,
    },
    { key: 'fixed', label: 'Despesas fixas ainda não lançadas', value: forecast.pendingFixed },
    { key: 'invoices', label: 'Faturas que vencem este mês', value: forecast.invoicesDue },
  ];

  return (
    <Card variant="default">
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`Previsão de fim de mês: ${headline}. Toque para ${expanded ? 'esconder' : 'ver'} o cálculo.`}
      >
        <View style={styles.header}>
          <View style={[styles.icon, { backgroundColor: withAlpha(tint, 0.16) }]}>
            <Ionicons name={atRisk ? 'trending-down' : 'trending-up'} size={layout.iconMd} color={tint} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.overline}>Previsão de fim de mês</Text>
            <Text style={[styles.headline, { color: tint }]} numberOfLines={2}>
              {headline}
            </Text>
          </View>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={layout.iconSm} color={colors.textMuted} />
        </View>

        <View style={styles.metrics}>
          <View style={styles.metric}>
            <Text style={styles.caption}>Resultado previsto</Text>
            <MoneyText
              value={forecast.projectedResult}
              signed
              privacy={isPrivacyMode}
              style={[styles.value, { color: forecast.projectedResult >= 0 ? colors.income : colors.expense }]}
            />
          </View>
          <View style={styles.metric}>
            <Text style={styles.caption}>{forecast.hasBalances ? 'Nas contas no fim do mês' : 'Gastos previstos'}</Text>
            <MoneyText
              value={forecast.hasBalances ? forecast.projectedCash : forecast.projectedExpense}
              privacy={isPrivacyMode}
              style={[
                styles.value,
                forecast.hasBalances && { color: forecast.projectedCash >= 0 ? colors.textPrimary : colors.expense },
              ]}
            />
          </View>
        </View>

        {forecast.budgetTotal > 0 ? (
          <Text style={[styles.caption, forecast.budgetOverrun > 0 && { color: colors.expense }]}>
            {forecast.budgetOverrun > 0 ? (
              <>
                Passa <MoneyText value={forecast.budgetOverrun} privacy={isPrivacyMode} /> da soma dos tetos (
                <MoneyText value={forecast.budgetTotal} privacy={isPrivacyMode} />)
              </>
            ) : (
              <>
                Dentro da soma dos tetos (<MoneyText value={forecast.budgetTotal} privacy={isPrivacyMode} />)
              </>
            )}
          </Text>
        ) : null}
      </TouchableOpacity>

      {expanded ? (
        <View>
          <CardDivider style={styles.divider} />
          {lines.map((line) => (
            <View key={line.key} style={styles.line}>
              <Text style={[styles.caption, styles.flex]}>{line.label}</Text>
              <MoneyText value={line.value} privacy={isPrivacyMode} style={styles.lineValue} />
            </View>
          ))}
          <Text style={styles.note}>
            Receitas do mês: <MoneyText value={forecast.income} privacy={isPrivacyMode} />.{' '}
            {forecast.isPreliminary ? 'Poucos dias de dados: a previsão ainda oscila. ' : ''}
            Compras no crédito contam no resultado quando acontecem e nas contas só pela fatura.
          </Text>
        </View>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overline: {
    ...typography.text.overline,
    color: colors.textMuted,
  },
  headline: {
    ...typography.text.cardTitle,
    marginTop: spacing[1],
  },
  metrics: {
    flexDirection: 'row',
    gap: spacing[6],
    marginTop: spacing[6],
    marginBottom: spacing[4],
  },
  metric: {
    flex: 1,
    gap: spacing[1],
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  value: {
    ...typography.monetary.subtitle,
    color: colors.textPrimary,
  },
  divider: {
    marginVertical: spacing[5],
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    paddingVertical: spacing[2],
  },
  lineValue: {
    ...typography.monetary.caption,
    color: colors.textPrimary,
  },
  note: {
    ...typography.text.caption,
    color: colors.textMuted,
    marginTop: spacing[4],
  },
});
