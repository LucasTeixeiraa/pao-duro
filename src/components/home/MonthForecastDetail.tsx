import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { MonthForecast } from '../../utils/forecast';
import { MoneyText } from '../ui';

interface MonthForecastDetailProps {
  forecast: MonthForecast;
  isPrivacyMode: boolean;
}

/** De onde vem cada número da previsão de fim de mês. */
export const MonthForecastDetail: React.FC<MonthForecastDetailProps> = ({ forecast, isPrivacyMode }) => {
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
    ...(forecast.hasBalances
      ? [{ key: 'cash', label: 'Nas contas no fim do mês', value: forecast.projectedCash }]
      : []),
  ];

  return (
    <View>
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
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing[4], paddingVertical: spacing[2] },
  lineValue: { ...typography.monetary.caption, color: colors.textPrimary },
  note: { ...typography.text.caption, color: colors.textMuted, marginTop: spacing[4] },
});
