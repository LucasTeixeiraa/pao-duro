import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Account, Category } from '../../types';
import { IconButton, MoneyText } from '../ui';

interface CategoryRowProps {
  category: Category;
  /** Conta padrão da categoria, se houver */
  account?: Account;
  isPrivacyMode: boolean;
  divider: boolean;
  onPress: () => void;
  /** Modo "Mudar a ordem": as setas entram no lugar do toque */
  ordering?: { isFirst: boolean; isLast: boolean; onMove: (direction: -1 | 1) => void };
}

/** Uma linha por categoria: subcategorias, teto e conta em texto; tocar abre a edição. */
export const CategoryRow: React.FC<CategoryRowProps> = ({
  category,
  account,
  isPrivacyMode,
  divider,
  onPress,
  ordering,
}) => {
  const count = category.subcategories.length;
  const isInactive = category.isActive === false;
  return (
    <TouchableOpacity
      style={[styles.row, divider && styles.divider, isInactive && styles.inactive]}
      onPress={onPress}
      disabled={Boolean(ordering)}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`Editar a categoria ${category.name}`}
    >
      <View style={[styles.icon, { backgroundColor: withAlpha(category.color, 0.15) }]}>
        <MaterialIcons
          name={(category.icon as keyof typeof MaterialIcons.glyphMap) || 'folder'}
          size={layout.iconMd}
          color={category.color}
        />
      </View>
      <View style={styles.flex}>
        <Text style={styles.name} numberOfLines={1}>
          {category.name}
        </Text>
        <Text style={styles.details} numberOfLines={1}>
          {count === 0 ? 'Sem subcategorias' : `${count} ${count === 1 ? 'subcategoria' : 'subcategorias'}`}
          {category.budgetLimit ? (
            <>
              {' · teto '}
              <MoneyText value={category.budgetLimit} privacy={isPrivacyMode} style={styles.details} />
            </>
          ) : null}
          {account ? ` · ${account.name}` : ''}
        </Text>
      </View>
      {ordering ? (
        <View style={styles.arrows}>
          <IconButton
            icon="arrow-up"
            disabled={ordering.isFirst}
            onPress={() => ordering.onMove(-1)}
            accessibilityLabel={`Subir ${category.name}`}
          />
          <IconButton
            icon="arrow-down"
            disabled={ordering.isLast}
            onPress={() => ordering.onMove(1)}
            accessibilityLabel={`Descer ${category.name}`}
          />
        </View>
      ) : (
        <Ionicons name="chevron-forward" size={layout.iconSm} color={colors.textMuted} />
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    minHeight: layout.rowMinHeight,
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing[5],
  },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  inactive: { opacity: 0.6 },
  icon: { width: 38, height: 38, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  name: { ...typography.text.cardTitle, color: colors.textPrimary },
  details: { ...typography.text.caption, color: colors.textSecondary },
  arrows: { flexDirection: 'row', gap: spacing[3] },
});
