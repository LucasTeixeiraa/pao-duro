import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, withAlpha } from '../theme/colors';
import { MonthlyHistoryItem } from '../types';
import { formatCurrency, maskValue } from '../utils/formatters';
import { EmptyState, MoneyText } from './ui';

interface MonthlyHistoryChartProps {
  data: MonthlyHistoryItem[];
  selectedMonthKey: string;
  onSelectMonth?: (monthKey: string) => void;
  isPrivacyMode?: boolean;
}

export const MonthlyHistoryChart: React.FC<MonthlyHistoryChartProps> = ({
  data,
  selectedMonthKey,
  onSelectMonth,
  isPrivacyMode = false,
}) => {
  // Sem lançamentos no período: mostra o cartão com um aviso em vez de sumir
  const hasData = data?.some((item) => item.income > 0 || item.expense > 0);
  if (!hasData) {
    return (
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="bar-chart-outline" size={18} color={colors.primaryLight} />
          <Text style={styles.title}>Receitas e despesas por mês</Text>
        </View>
        <EmptyState
          compact
          icon="bar-chart-outline"
          title="Ainda sem histórico"
          description="Receitas e despesas de cada mês aparecem aqui assim que você lançar."
        />
      </View>
    );
  }

  // Encontra o maior valor absoluto para normalizar a altura máxima das barras (120px)
  const maxAmount = Math.max(
    ...data.map((item) => Math.max(item.income, item.expense)),
    100 // fallback para evitar divisão por 0
  );

  const totalIncomePeriod = data.reduce((acc, item) => acc + item.income, 0);
  const totalExpensePeriod = data.reduce((acc, item) => acc + item.expense, 0);
  const avgNetMonthly =
    data.length > 0
      ? (totalIncomePeriod - totalExpensePeriod) / data.length
      : 0;

  const BAR_MAX_HEIGHT = 110;

  return (
    <View style={styles.card}>
      {/* Cabeçalho */}
      <View style={styles.header}>
        <View>
          <View style={styles.titleRow}>
            <Ionicons name="bar-chart-outline" size={18} color={colors.primaryLight} />
            <Text style={styles.title}>Receitas e despesas por mês</Text>
          </View>
          <Text style={styles.subtitle}>
            {data.length === 1
              ? 'Resumo do mês selecionado'
              : `Histórico dos últimos ${data.length} meses`}
          </Text>
        </View>

        {/* Legenda */}
        <View style={styles.legendContainer}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.income }]} />
            <Text style={styles.legendText}>Receitas</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.expense }]} />
            <Text style={styles.legendText}>Despesas</Text>
          </View>
        </View>
      </View>

      {/* Área das Barras */}
      <View style={styles.chartContainer}>
        {data.map((item) => {
          const isSelected = item.monthKey === selectedMonthKey;
          const incomeHeight = Math.max(
            (item.income / maxAmount) * BAR_MAX_HEIGHT,
            item.income > 0 ? 4 : 0
          );
          const expenseHeight = Math.max(
            (item.expense / maxAmount) * BAR_MAX_HEIGHT,
            item.expense > 0 ? 4 : 0
          );

          return (
            <TouchableOpacity
              key={item.monthKey}
              style={[
                styles.monthColumn,
                isSelected && styles.monthColumnSelected,
              ]}
              onPress={() => onSelectMonth && onSelectMonth(item.monthKey)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Mês ${item.monthLabel}: Receita ${maskValue(formatCurrency(item.income), isPrivacyMode)}, Despesa ${maskValue(formatCurrency(item.expense), isPrivacyMode)}`}
            >
              {/* Barra de Comparação Lado a Lado */}
              <View style={styles.barsWrapper}>
                {/* Barra de Receita */}
                <View
                  style={[
                    styles.bar,
                    {
                      height: incomeHeight,
                      backgroundColor: isSelected ? colors.incomeLight : colors.income,
                    },
                  ]}
                />
                {/* Barra de Despesa */}
                <View
                  style={[
                    styles.bar,
                    {
                      height: expenseHeight,
                      backgroundColor: isSelected ? colors.expenseLight : colors.expense,
                    },
                  ]}
                />
              </View>

              {/* Rótulo do Mês */}
              <View
                style={[
                  styles.labelPill,
                  isSelected && styles.labelPillSelected,
                ]}
              >
                <Text
                  style={[
                    styles.monthLabelText,
                    isSelected && styles.monthLabelTextSelected,
                  ]}
                >
                  {item.monthLabel}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Linha de Base e Resumo do Período */}
      <View style={styles.divider} />

      <View style={styles.footerRow}>
        <View style={styles.footerItem}>
          <Text style={styles.footerLabel}>Sobra média por mês</Text>
          <MoneyText
            value={avgNetMonthly}
            privacy={isPrivacyMode}
            style={[
              styles.footerValue,
              { color: avgNetMonthly >= 0 ? colors.income : colors.accentRed },
            ]}
          />
        </View>

        <View style={styles.verticalDivider} />

        <View style={styles.footerItem}>
          <Text style={styles.footerLabel}>
            {data.length === 1 ? 'Total de despesas' : `Despesas (${data.length}M)`}
          </Text>
          <MoneyText
            value={totalExpensePeriod}
            privacy={isPrivacyMode}
            style={[styles.footerValue, { color: colors.textPrimary }]}
          />
        </View>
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
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  legendContainer: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  chartContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 140,
    paddingTop: 10,
    paddingHorizontal: 4,
  },
  monthColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingVertical: 4,
    borderRadius: 8,
  },
  monthColumnSelected: {
    backgroundColor: withAlpha(colors.primary, 0.08),
  },
  barsWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    height: 110,
    marginBottom: 8,
  },
  bar: {
    width: 10,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    minHeight: 2,
  },
  labelPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  labelPillSelected: {
    backgroundColor: colors.primary,
  },
  monthLabelText: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '600',
  },
  monthLabelTextSelected: {
    color: colors.onAccent,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginTop: 12,
    marginBottom: 12,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  footerItem: {
    alignItems: 'center',
  },
  footerLabel: {
    fontSize: 11,
    color: colors.textMuted,
    marginBottom: 2,
  },
  footerValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  verticalDivider: {
    width: 1,
    height: 24,
    backgroundColor: colors.border,
  },
});
