import React from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, TouchableOpacity, TouchableOpacityProps, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../theme/colors';
import { layout, radius } from '../../theme/spacing';

export interface IconButtonProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  /** Obrigatório: descreve a ação para leitores de tela */
  accessibilityLabel: string;
  color?: string;
  /** `surface`: com fundo e borda · `ghost`: só o ícone */
  variant?: 'surface' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  hitSlop?: TouchableOpacityProps['hitSlop'];
  style?: StyleProp<ViewStyle>;
}

/** Botão só de ícone, com alvo de toque mínimo de 48dp. */
export const IconButton: React.FC<IconButtonProps> = ({
  icon,
  onPress,
  accessibilityLabel,
  color = colors.textPrimary,
  variant = 'surface',
  loading = false,
  disabled = false,
  hitSlop,
  style,
}) => (
  <TouchableOpacity
    style={[styles.base, variant === 'surface' && styles.surface, disabled && styles.disabled, style]}
    onPress={() => {
      void Haptics.selectionAsync();
      onPress();
    }}
    disabled={disabled || loading}
    hitSlop={hitSlop}
    activeOpacity={0.7}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    accessibilityState={{ disabled: disabled || loading, busy: loading }}
  >
    {loading ? (
      <ActivityIndicator size="small" color={color} />
    ) : (
      <Ionicons name={icon} size={layout.iconMd} color={color} />
    )}
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  base: {
    width: layout.touchTarget,
    height: layout.touchTarget,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  surface: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  disabled: {
    opacity: 0.5,
  },
});
