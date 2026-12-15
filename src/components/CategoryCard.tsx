import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { colors, withAlpha } from '../theme/colors';
import { Category, CategoryClassification } from '../types';
import { useFinancial } from '../context/FinancialContext';
import { MoneyText } from './ui';

interface CategoryCardProps {
  category: Category;
  index?: number;
  totalCategories?: number;
  onEdit?: (category: Category) => void;
  /** Inativar (categoria ativa) ou reativar (inativa). A confirmação fica com a tela. */
  onToggleActive?: (category: Category) => void;
  onMoveUp?: (index: number) => void;
  onMoveDown?: (index: number) => void;
  onToggleFavorite?: (categoryId: string, subcategory: string) => void;
}

const getClassificationConfig = (classification: CategoryClassification) => {
  switch (classification) {
    case 'receita':
      return {
        label: 'Receita',
        bgColor: colors.incomeSoft,
        textColor: colors.income,
        icon: 'trending-up' as const,
      };
    case 'despesa_fixa':
      return {
        label: 'Despesa Fixa',
        bgColor: withAlpha(colors.primary, 0.15),
        textColor: colors.primaryLight,
        icon: 'lock-closed-outline' as const,
      };
    case 'despesa_variavel':
      return {
        label: 'Despesa Variável',
        bgColor: withAlpha(colors.brand, 0.15),
        textColor: colors.accentYellow,
        icon: 'cart-outline' as const,
      };
  }
};

export const CategoryCard: React.FC<CategoryCardProps> = ({
  category,
  index = 0,
  totalCategories = 1,
  onEdit,
  onToggleActive,
  onMoveUp,
  onMoveDown,
  onToggleFavorite,
}) => {
  const { isPrivacyMode } = useFinancial();
  const badgeConfig = getClassificationConfig(category.classification);

  const isInactive = category.isActive === false;

  return (
    <View style={[styles.card, isInactive && styles.cardInactive]}>
      {/* Header Row: Icon, Name, Classification Badge, Reorder & Actions */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          style={styles.leftInfo}
          onPress={() => onEdit?.(category)}
          activeOpacity={0.7}
        >
          <View
            style={[
              styles.iconWrapper,
              { backgroundColor: withAlpha(category.color, 0.13) },
            ]}
          >
            <MaterialIcons
              name={
                (category.icon as keyof typeof MaterialIcons.glyphMap) ||
                'folder'
              }
              size={24}
              color={category.color}
            />
          </View>
          <View style={styles.titleArea}>
            <Text style={styles.categoryName} numberOfLines={1}>
              {category.name}
            </Text>
            <View style={styles.badgeRow}>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: badgeConfig.bgColor },
                ]}
              >
                <Ionicons
                  name={badgeConfig.icon}
                  size={11}
                  color={badgeConfig.textColor}
                />
                <Text
                  style={[styles.badgeText, { color: badgeConfig.textColor }]}
                >
                  {badgeConfig.label}
                </Text>
              </View>

              {isInactive ? (
                <View style={styles.inactiveBadge}>
                  <Text style={styles.inactiveBadgeText}>Inativa</Text>
                </View>
              ) : null}
              {category.budgetLimit && category.budgetLimit > 0 ? (
                <View style={styles.budgetBadge}>
                  <Text style={styles.budgetBadgeText}>
                    Teto: <MoneyText value={category.budgetLimit} privacy={isPrivacyMode} />
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </TouchableOpacity>

        {/* Action Buttons: Subir, Descer, Editar, Excluir */}
        <View style={styles.actionButtonsRow}>
          {onMoveUp && (
            <TouchableOpacity
              style={[
                styles.arrowBtn,
                index === 0 && styles.arrowDisabled,
              ]}
              disabled={index === 0}
              onPress={() => onMoveUp(index)}
              accessibilityLabel="Mover para cima"
              hitSlop={9}
            >
              <Ionicons
                name="arrow-up"
                size={14}
                color={index === 0 ? colors.surfaceSubtle : colors.textPrimary}
              />
            </TouchableOpacity>
          )}

          {onMoveDown && (
            <TouchableOpacity
              style={[
                styles.arrowBtn,
                index === totalCategories - 1 && styles.arrowDisabled,
              ]}
              disabled={index === totalCategories - 1}
              onPress={() => onMoveDown(index)}
              accessibilityLabel="Mover para baixo"
              hitSlop={9}
            >
              <Ionicons
                name="arrow-down"
                size={14}
                color={
                  index === totalCategories - 1
                    ? colors.surfaceSubtle
                    : colors.textPrimary
                }
              />
            </TouchableOpacity>
          )}

          {/* Botão de Edição ao lado da Exclusão */}
          {onEdit && (
            <TouchableOpacity
              style={styles.editButton}
              onPress={() => onEdit(category)}
              accessibilityLabel="Editar categoria"
              hitSlop={8}
            >
              <Ionicons
                name="pencil-outline"
                size={16}
                color={colors.primaryLight}
              />
            </TouchableOpacity>
          )}

          {onToggleActive && (
            <TouchableOpacity
              style={isInactive ? styles.reactivateButton : styles.deleteButton}
              onPress={() => onToggleActive(category)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel={isInactive ? 'Reativar categoria' : 'Inativar categoria'}
            >
              <Ionicons
                name={isInactive ? 'eye-outline' : 'eye-off-outline'}
                size={16}
                color={isInactive ? colors.income : colors.accentRed}
              />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Subcategories Section */}
      <View style={styles.subcategoriesSection}>
        <View style={styles.subcategoriesHeader}>
          <Text style={styles.subcategoriesLabel}>
            Subcategorias ({category.subcategories.length})
          </Text>
        </View>

        {category.subcategories.length > 0 ? (
          <View style={styles.chipsContainer}>
            {category.subcategories.map((sub, sIdx) => {
              const isDefault = sIdx === 0;
              return (
                <View
                  key={`${sub}-${sIdx}`}
                  style={[
                    styles.subChip,
                    isDefault && {
                      borderColor: category.color,
                      backgroundColor: `${category.color}15`,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.subChipText,
                      isDefault && {
                        color: colors.textPrimary,
                        fontWeight: '700',
                      },
                    ]}
                  >
                    {sub} {isDefault ? '• Padrão' : ''}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={styles.noSubcategoriesText}>
            Nenhuma subcategoria cadastrada
          </Text>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  leftInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  iconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  titleArea: {
    flex: 1,
  },
  categoryName: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  budgetBadge: {
    backgroundColor: withAlpha(colors.info, 0.15),
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  budgetBadgeText: {
    fontSize: 11,
    color: colors.accentBlue,
    fontWeight: '600',
  },
  actionButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  arrowBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  arrowDisabled: {
    opacity: 0.3,
  },
  editButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: withAlpha(colors.primary, 0.15),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: withAlpha(colors.primary, 0.3),
  },
  cardInactive: {
    opacity: 0.6,
  },
  inactiveBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  inactiveBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textMuted,
  },
  reactivateButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.incomeSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: withAlpha(colors.income, 0.3),
  },
  deleteButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: withAlpha(colors.danger, 0.1),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: withAlpha(colors.danger, 0.3),
  },
  subcategoriesSection: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  subcategoriesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  subcategoriesLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  favNotice: {
    fontSize: 10,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  subChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  subChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  noSubcategoriesText: {
    fontSize: 12,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
});
