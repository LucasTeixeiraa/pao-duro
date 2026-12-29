import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Category, CategoryBudgetInfo } from '../../types';
import { formatCurrency, formatPercentage, maskValue } from '../../utils/formatters';
import { Card, EmptyState, MoneyText, ProgressBar } from '../ui';

interface BudgetListProps {
  budgets: CategoryBudgetInfo[];
  isPrivacyMode: boolean;
  onDefine: () => void;
  /** Toque num teto: abre a edição */
  onEdit: (category: Category) => void;
}

/** Tetos de gasto por categoria no mês: quanto já foi e quanto resta. */
export const BudgetList: React.FC<BudgetListProps> = ({ budgets, isPrivacyMode, onDefine, onEdit }) => {
  const money = (value: number) => maskValue(formatCurrency(value), isPrivacyMode);

  if (budgets.length === 0) {
    return (
      <Card variant="default">
        <EmptyState
          compact
          icon="speedometer-outline"
          title="Nenhum teto definido"
          description="Defina um limite mensal por categoria (ex.: Mercado, Lazer) para acompanhar aqui."
          actionLabel="Definir tetos"
          onAction={onDefine}
        />
      </Card>
    );
  }

  return (
    <Card variant="default" padding="none">
      {budgets.map(({ category, spent, limit, usagePercent }, index) => {
        const over = spent > limit;
        // Verde < 80% · amarelo de 80% até antes de 100% · vermelho a partir de 100%
        const barColor =
          over || usagePercent >= 100
            ? colors.expense
            : usagePercent >= 80
              ? colors.warning
              : colors.primary;
        return (
          <TouchableOpacity
            key={category.id}
            style={[styles.row, index > 0 && styles.rowDivider]}
            onPress={() => onEdit(category)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`${category.name}: ${money(spent)} de ${money(limit)}, ${formatPercentage(usagePercent, 2)}`}
            accessibilityHint="Toque para editar o teto"
          >
            <View style={styles.header}>
              <View style={[styles.icon, { backgroundColor: withAlpha(category.color, 0.16) }]}>
                <MaterialIcons
                  name={category.icon as React.ComponentProps<typeof MaterialIcons>['name']}
                  size={layout.iconSm}
                  color={category.color}
                />
              </View>
              <Text style={styles.name} numberOfLines={1}>
                {category.name}
              </Text>
              <Text style={[styles.values, over && { color: colors.expense }]}>
                <MoneyText value={spent} privacy={isPrivacyMode} />{' '}
                <Text style={styles.limit}>
                  / <MoneyText value={limit} privacy={isPrivacyMode} />
                </Text>
              </Text>
            </View>
            <ProgressBar
              progress={Math.min(100, usagePercent)}
              color={barColor}
              trackColor={withAlpha(barColor, 0.18)}
              height={6}
            />
            <View style={styles.footer}>
              <Text style={[styles.caption, over && { color: colors.expense }]}>
                {over ? (
                  <>
                    Passou <MoneyText value={spent - limit} privacy={isPrivacyMode} /> do teto
                  </>
                ) : (
                  <>
                    Restam <MoneyText value={limit - spent} privacy={isPrivacyMode} />
                  </>
                )}
              </Text>
              <Text style={[styles.caption, { color: barColor }]}>
                {formatPercentage(usagePercent, 2)}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </Card>
  );
};

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing[6],
    gap: spacing[4],
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  icon: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    flex: 1,
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  values: {
    ...typography.monetary.caption,
    color: colors.textPrimary,
  },
  limit: {
    color: colors.textSecondary,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
});
