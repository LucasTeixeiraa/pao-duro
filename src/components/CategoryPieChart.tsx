import React, { useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { colors, swatches } from '../theme/colors';
import { CategoryExpense, Transaction } from '../types';
import { formatPercentage } from '../utils/formatters';
import { MoneyText } from './ui';

export interface CategoryPieChartProps {
  data: CategoryExpense[];
  transactions?: Transaction[];
  title?: string;
  periodLabel?: string;
  isPrivacyMode?: boolean;
  onSelectCategory?: (categoryName: string) => void;
}

const DONUT_SIZE = 190;
const STROKE_WIDTH = 22;
const RADIUS = (DONUT_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const MAX_SLICES = 8;
const OTHERS_LABEL = 'Outras';

/** "25,0%": sempre 1 casa, para a legenda não misturar "25%" com "12,34%". */
const formatShare = (pct: number) =>
  `${pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

/**
 * Prepara a legenda: ordena, agrupa o excedente em "Outras", troca cores repetidas
 * por cores livres da paleta e distribui os décimos pelo maior resto (soma = 100,0%).
 */
function buildDisplayData(data: CategoryExpense[]): CategoryExpense[] {
  const sorted = [...data].filter((d) => d.amount > 0).sort((a, b) => b.amount - a.amount);
  let items = sorted;
  if (sorted.length > MAX_SLICES) {
    const rest = sorted.slice(MAX_SLICES - 1);
    items = [
      ...sorted.slice(0, MAX_SLICES - 1),
      {
        ...rest[0],
        name: OTHERS_LABEL,
        icon: 'more-horiz',
        color: colors.textMuted,
        amount: rest.reduce((sum, r) => sum + r.amount, 0),
      },
    ];
  }

  const used = new Set<string>();
  const palette = [...swatches];
  items = items.map((item) => {
    let color = item.color;
    if (used.has(color.toLowerCase())) {
      color = palette.find((c) => !used.has(c.toLowerCase())) ?? color;
    }
    used.add(color.toLowerCase());
    return { ...item, color };
  });

  const total = items.reduce((sum, it) => sum + it.amount, 0);
  if (total <= 0) return items.map((it) => ({ ...it, percentage: 0 }));
  const raw = items.map((it) => (it.amount / total) * 1000);
  const tenths = raw.map(Math.floor);
  let missing = 1000 - tenths.reduce((a, b) => a + b, 0);
  raw
    .map((r, idx) => ({ idx, rem: r - Math.floor(r) }))
    .sort((a, b) => b.rem - a.rem)
    .forEach(({ idx }) => {
      if (missing > 0) {
        tenths[idx] += 1;
        missing -= 1;
      }
    });
  return items.map((it, idx) => ({ ...it, percentage: tenths[idx] / 10 }));
}

export const CategoryPieChart: React.FC<CategoryPieChartProps> = ({
  data,
  transactions = [],
  title = 'Despesas por categoria',
  periodLabel,
  isPrivacyMode = false,
  onSelectCategory,
}) => {
  const [selectedCatName, setSelectedCatName] = useState<string | null>(null);

  const totalExpense = useMemo(
    () => data.reduce((acc, item) => acc + item.amount, 0),
    [data]
  );

  // Legenda e fatias: até 7 categorias + "Outras", cores sem repetição e
  // percentuais com 1 casa que somam exatamente 100%
  const displayData = useMemo(() => buildDisplayData(data), [data]);

  const activeCategory = useMemo(() => {
    if (!selectedCatName) return null;
    return displayData.find((d) => d.name === selectedCatName) || null;
  }, [displayData, selectedCatName]);

  // Subcategorias agrupadas da categoria selecionada para o Drill-Down
  const subcategoryBreakdown = useMemo(() => {
    if (!activeCategory || transactions.length === 0) return [];

    const catTxs = transactions.filter(
      (tx) =>
        (tx.classification === 'despesa_variavel' || tx.classification === 'despesa_fixa') &&
        tx.categoryName === activeCategory.name
    );

    const groupMap = new Map<string, number>();
    for (const tx of catTxs) {
      const key = tx.subcategory?.trim() || 'Sem subcategoria';
      groupMap.set(key, (groupMap.get(key) || 0) + tx.amount);
    }

    const catTotal = activeCategory.amount > 0 ? activeCategory.amount : 1;
    return Array.from(groupMap.entries())
      .map(([name, amount]) => ({
        name,
        amount,
        percentage: (amount / catTotal) * 100,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [activeCategory, transactions]);

  // Fatias do Donut com offset acumulado
  const slices = useMemo(() => {
    if (totalExpense <= 0) return [];
    let accumulatedAngle = 0;

    return displayData.map((item) => {
      const ratio = item.amount / totalExpense;
      const strokeDasharray = `${ratio * CIRCUMFERENCE} ${CIRCUMFERENCE}`;
      const strokeDashoffset = -accumulatedAngle * CIRCUMFERENCE;
      accumulatedAngle += ratio;

      return {
        ...item,
        ratio,
        strokeDasharray,
        strokeDashoffset,
      };
    });
  }, [displayData, totalExpense]);

  const handleToggleCategory = (catName: string) => {
    void Haptics.selectionAsync();
    const next = selectedCatName === catName ? null : catName;
    setSelectedCatName(next);
    if (onSelectCategory) {
      onSelectCategory(next || '');
    }
  };

  if (data.length === 0) {
    return (
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>{title}</Text>
        </View>
        <View style={styles.emptyContainer}>
          <Ionicons name="pie-chart-outline" size={40} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>
            {periodLabel ? `Sem despesas em ${periodLabel}` : 'Sem despesas neste período'}
          </Text>
          <Text style={styles.emptySubtitle}>
            Quando você lançar gastos, a distribuição por categorias aparecerá aqui.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      {/* Header do Card */}
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>
            {periodLabel ? `Distribuição em ${periodLabel}` : 'Distribuição proporcional'}
          </Text>
        </View>
        <View style={styles.totalBadge}>
          <Text style={styles.totalBadgeLabel}>Total</Text>
          <MoneyText value={totalExpense} privacy={isPrivacyMode} style={styles.totalBadgeValue} />
        </View>
      </View>

      {/* Gráfico Donut Vetorial Interativo (react-native-svg) */}
      <View style={styles.donutContainer}>
        <View style={styles.svgWrapper}>
          <Svg
            width={DONUT_SIZE}
            height={DONUT_SIZE}
            viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`}
          >
            {/* Círculo de fundo translúcido */}
            <Circle
              cx={DONUT_SIZE / 2}
              cy={DONUT_SIZE / 2}
              r={RADIUS}
              stroke={colors.surfaceElevated}
              strokeWidth={STROKE_WIDTH}
              fill="none"
            />

            {/* Fatias coloridas */}
            <G rotation="-90" origin={`${DONUT_SIZE / 2}, ${DONUT_SIZE / 2}`}>
              {slices.map((slice) => {
                const isSelected = selectedCatName === slice.name;
                return (
                  <Circle
                    key={slice.name}
                    cx={DONUT_SIZE / 2}
                    cy={DONUT_SIZE / 2}
                    r={RADIUS}
                    stroke={slice.color}
                    strokeWidth={isSelected ? STROKE_WIDTH + 4 : STROKE_WIDTH}
                    strokeDasharray={slice.strokeDasharray}
                    strokeDashoffset={slice.strokeDashoffset}
                    strokeLinecap="round"
                    fill="none"
                    opacity={selectedCatName && !isSelected ? 0.35 : 1}
                  />
                );
              })}
            </G>
          </Svg>

          {/* Centro do Donut com Informação Contextual */}
          <View style={styles.donutCenter}>
            {activeCategory ? (
              <>
                <View
                  style={[
                    styles.centerIconPill,
                    { backgroundColor: `${activeCategory.color}25` },
                  ]}
                >
                  <MaterialIcons
                    name={(activeCategory.icon as any) || 'folder'}
                    size={16}
                    color={activeCategory.color}
                  />
                </View>
                <Text style={styles.centerCategoryName} numberOfLines={1}>
                  {activeCategory.name}
                </Text>
                <MoneyText value={activeCategory.amount} privacy={isPrivacyMode} style={styles.centerAmount} numberOfLines={1} />
                <Text style={styles.centerPercentage}>
                  {formatShare(activeCategory.percentage)}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.centerTotalLabel}>Total gasto</Text>
                <MoneyText value={totalExpense} privacy={isPrivacyMode} style={styles.centerAmount} numberOfLines={1} />
                <Text style={styles.centerHint}>Toque para detalhar</Text>
              </>
            )}
          </View>
        </View>
      </View>

      {/* DRILL-DOWN: Se uma categoria estiver selecionada, mostra as subcategorias */}
      {activeCategory ? (
        <View style={styles.drillDownContainer}>
          <View style={styles.drillDownHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <MaterialIcons
                name={(activeCategory.icon as any) || 'folder'}
                size={18}
                color={activeCategory.color}
              />
              <Text style={styles.drillDownTitle}>
                Subcategorias de {activeCategory.name}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => setSelectedCatName(null)}
              activeOpacity={0.7}
            >
              <Ionicons name="close-circle" size={16} color={colors.textSecondary} />
              <Text style={styles.backButtonText}>Todas</Text>
            </TouchableOpacity>
          </View>

          {subcategoryBreakdown.length > 0 ? (
            <View style={styles.subcategoriesList}>
              {subcategoryBreakdown.map((sub) => (
                <View key={sub.name} style={styles.subcategoryRow}>
                  <View style={styles.subcategoryTop}>
                    <Text style={styles.subcategoryName} numberOfLines={1}>
                      {sub.name}
                    </Text>
                    <View style={styles.subcategoryValues}>
                      <MoneyText value={sub.amount} privacy={isPrivacyMode} style={styles.subcategoryAmount} />
                      <Text style={styles.subcategoryPct}>
                        ({formatPercentage(sub.percentage, 2)})
                      </Text>
                    </View>
                  </View>
                  {/* Barra de progresso da subcategoria */}
                  <View style={styles.subProgressBarBg}>
                    <View
                      style={[
                        styles.subProgressBarFill,
                        {
                          width: `${Math.min(100, Math.max(3, sub.percentage))}%`,
                          backgroundColor: activeCategory.color,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.noSubcategoriesText}>
              Nenhum lançamento com subcategoria neste período.
            </Text>
          )}
        </View>
      ) : (
        /* Pílulas de Categoria (Grid) quando nenhuma está selecionada */
        <View style={styles.breakdownGrid}>
          {displayData.map((item) => {
            return (
              <TouchableOpacity
                key={item.name}
                style={styles.breakdownPill}
                disabled={item.name === OTHERS_LABEL}
                onPress={() => handleToggleCategory(item.name)}
                activeOpacity={0.75}
              >
                <View style={[styles.dot, { backgroundColor: item.color }]} />
                <View style={styles.pillContent}>
                  {/* Até 2 linhas: nomes longos como "Contas & Serviços" não são cortados */}
                  <Text style={styles.categoryName} numberOfLines={2}>
                    {item.name}
                  </Text>
                  <Text style={styles.categoryPercent}>
                    {formatShare(item.percentage)}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.borderGlass,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  totalBadge: {
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'flex-end',
  },
  totalBadgeLabel: {
    fontSize: 10,
    color: colors.textMuted,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  totalBadgeValue: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  donutContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  svgWrapper: {
    position: 'relative',
    width: DONUT_SIZE,
    height: DONUT_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenter: {
    position: 'absolute',
    width: DONUT_SIZE - STROKE_WIDTH * 2 - 16,
    height: DONUT_SIZE - STROKE_WIDTH * 2 - 16,
    borderRadius: (DONUT_SIZE - STROKE_WIDTH * 2 - 16) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  centerIconPill: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  centerCategoryName: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  centerTotalLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  centerAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
    marginVertical: 2,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  centerPercentage: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  centerHint: {
    fontSize: 10,
    color: colors.textMuted,
  },
  drillDownContainer: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  drillDownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  drillDownTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  backButtonText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  subcategoriesList: {
    gap: 10,
  },
  subcategoryRow: {
    gap: 4,
  },
  subcategoryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  subcategoryName: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
    flex: 1,
  },
  subcategoryValues: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subcategoryAmount: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  subcategoryPct: {
    fontSize: 11,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  subProgressBarBg: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceElevated,
    overflow: 'hidden',
  },
  subProgressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  noSubcategoriesText: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: 12,
  },
  breakdownGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  breakdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    minWidth: '47%',
    flex: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pillContent: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  categoryName: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
    flex: 1,
    marginRight: 4,
  },
  categoryPercent: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  emptySubtitle: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
});
