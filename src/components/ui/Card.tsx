import React from 'react';
import {
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';

// ─── Tipos ───────────────────────────────────────────────────────────────────

/**
 * - `default`   card padrão de conteúdo
 * - `highlight` card de destaque (saldo, resumo), tingido pela cor `accent`
 * - `row`       linha de lista, sem borda, conteúdo em linha
 * - `surface` / `elevated`  variantes legadas, mantidas para as telas atuais
 */
type CardVariant = 'default' | 'highlight' | 'row' | 'surface' | 'elevated';
type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface CardProps {
  children: React.ReactNode;
  variant?: CardVariant;
  /** Cor de destaque da variante `highlight` (padrão: primária) */
  accent?: string;
  /** Sobrescreve o espaçamento interno da variante */
  padding?: CardPadding;
  style?: StyleProp<ViewStyle>;
  /** Torna o card tocável */
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
}

// ─── Tokens por variante ─────────────────────────────────────────────────────

const paddingValue: Record<CardPadding, number> = {
  none: 0,
  sm: spacing[6],
  md: layout.cardPadding,
  lg: spacing[12],
};

function variantStyle(variant: CardVariant, accent: string): ViewStyle {
  switch (variant) {
    case 'highlight':
      return {
        backgroundColor: withAlpha(accent, 0.12),
        borderColor: withAlpha(accent, 0.35),
        borderWidth: 1,
        borderRadius: radius.xl,
        padding: spacing[10],
      };
    case 'row':
      return {
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing[6],
        minHeight: layout.rowMinHeight,
        paddingVertical: spacing[4],
      };
    case 'elevated':
      return {
        backgroundColor: colors.surfaceElevated,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: spacing[12],
      };
    case 'surface':
      return {
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: spacing[12],
      };
    default:
      return {
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: layout.cardPadding,
      };
  }
}

// ─── Componente ──────────────────────────────────────────────────────────────

export const Card: React.FC<CardProps> = ({
  children,
  variant = 'surface',
  accent = colors.primary,
  padding,
  style,
  onPress,
  onLongPress,
  accessibilityLabel,
}) => {
  const containerStyle = [
    variantStyle(variant, accent),
    padding !== undefined && { padding: paddingValue[padding] },
    style,
  ];

  if (onPress || onLongPress) {
    return (
      <TouchableOpacity
        onPress={
          onPress
            ? () => {
                Haptics.selectionAsync();
                onPress();
              }
            : undefined
        }
        onLongPress={onLongPress}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={containerStyle}
      >
        {children}
      </TouchableOpacity>
    );
  }

  return (
    <View style={containerStyle} accessibilityLabel={accessibilityLabel}>
      {children}
    </View>
  );
};

// Divisor sutil para separar linhas dentro de um card
export const CardDivider: React.FC<{ style?: StyleProp<ViewStyle> }> = ({ style }) => (
  <View style={[styles.divider, style]} />
);

const styles = StyleSheet.create({
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairline,
  },
});
