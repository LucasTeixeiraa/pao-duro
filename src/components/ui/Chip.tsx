import React from 'react';
import { StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** Cor de destaque quando selecionado e da bolinha indicadora (padrão: primária) */
  color?: string;
  /** Mostra uma bolinha com a cor (útil para categorias) */
  dot?: boolean;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  style?: StyleProp<ViewStyle>;
}

/** Etiqueta selecionável para filtros e escolhas rápidas. */
export const Chip: React.FC<ChipProps> = ({
  label,
  selected = false,
  onPress,
  color = colors.primary,
  dot = false,
  icon,
  style,
}) => {
  const content = (
    <>
      {dot ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      {icon ? (
        <Ionicons name={icon} size={14} color={selected ? color : colors.textSecondary} />
      ) : null}
      <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>
        {label}
      </Text>
    </>
  );
  const chipStyle = [
    styles.chip,
    selected && { borderColor: color, backgroundColor: withAlpha(color, 0.16) },
    style,
  ];

  if (!onPress) {
    return <View style={chipStyle}>{content}</View>;
  }
  return (
    <TouchableOpacity
      style={chipStyle}
      onPress={onPress}
      activeOpacity={0.75}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
    >
      {content}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: layout.touchTarget - spacing[4],
    paddingHorizontal: spacing[6],
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
  },
  label: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  labelSelected: {
    color: colors.textPrimary,
    fontWeight: typography.weight.bold,
  },
});
