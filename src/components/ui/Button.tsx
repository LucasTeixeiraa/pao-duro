import React, { useRef } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableOpacityProps,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radius, spacing } from '../../theme/spacing';
import { runWithPressLock } from '../../utils/pressLock';

// ─── Types ───────────────────────────────────────────────────────────────────

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'ghostDanger';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<TouchableOpacityProps, 'style'> {
  /** Button label text */
  label: string;
  /** Press handler */
  /** Se retornar uma promise, o botão ignora novos toques até ela terminar. */
  onPress: () => unknown;
  /** Visual variant */
  variant?: ButtonVariant;
  /** Optional Ionicons icon name rendered to the left of the label */
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  /** Show spinner and disable interactions */
  loading?: boolean;
  /** Disable the button */
  disabled?: boolean;
  /** Height / text scale */
  size?: ButtonSize;
  /** Ocupa toda a largura disponível */
  fullWidth?: boolean;
}

// ─── Variant tokens ───────────────────────────────────────────────────────────

const variantStyles: Record<
  ButtonVariant,
  { bg: string; text: string; border?: string }
> = {
  primary: {
    bg: colors.primary,
    text: colors.onPrimary,
  },
  secondary: {
    bg: colors.surfaceElevated,
    text: colors.textPrimary,
    border: colors.border,
  },
  danger: {
    bg: colors.expense,
    text: colors.textPrimary,
  },
  ghost: {
    bg: colors.transparent,
    text: colors.primaryLight,
  },
  /** Excluir ou remover: discreto, mas com a cor do que apaga */
  ghostDanger: {
    bg: colors.transparent,
    text: colors.expense,
  },
};

// ─── Size tokens ─────────────────────────────────────────────────────────────

const sizeStyles: Record<ButtonSize, { height: number; fontSize: number; iconSize: number; px: number }> = {
  sm: { height: 36, fontSize: typography.size.sm, iconSize: 15, px: spacing[12] },
  md: { height: 48, fontSize: typography.size.base, iconSize: 18, px: spacing[16] },
  lg: { height: 56, fontSize: typography.size.lg, iconSize: 20, px: spacing[20] },
};

// ─── Component ───────────────────────────────────────────────────────────────

export const Button: React.FC<ButtonProps> = ({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  size = 'md',
  fullWidth = false,
  ...rest
}) => {
  const vs = variantStyles[variant];
  const ss = sizeStyles[size];
  const isDisabled = disabled || loading;

  // Trava síncrona contra toque duplo (ver utils/pressLock)
  const pressLock = useRef(false);

  const handlePress = () => {
    if (isDisabled || pressLock.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    runWithPressLock(pressLock, onPress);
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.75}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      // O tamanho `sm` tem 36 de altura; o hitSlop completa o alvo mínimo de 48dp
      hitSlop={size === 'sm' ? 6 : undefined}
      style={[
        styles.base,
        fullWidth && styles.fullWidth,
        {
          backgroundColor: vs.bg,
          height: ss.height,
          paddingHorizontal: ss.px,
          borderRadius: radius.md,
          borderWidth: vs.border ? 1 : 0,
          borderColor: vs.border ?? colors.transparent,
          opacity: isDisabled ? 0.5 : 1,
        },
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={vs.text} size="small" />
      ) : (
        <View style={styles.row}>
          {icon && (
            <Ionicons
              name={icon}
              size={ss.iconSize}
              color={vs.text}
              style={styles.icon}
            />
          )}
          <Text
            style={[
              styles.label,
              { color: vs.text, fontSize: ss.fontSize },
            ]}
            numberOfLines={1}
            // Rede de segurança: encolhe um pouco antes de cortar o rótulo com "…"
            adjustsFontSizeToFit
            minimumFontScale={0.85}
          >
            {label}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    marginRight: 7,
  },
  label: {
    fontWeight: typography.weight.semibold,
    letterSpacing: typography.tracking.wide,
  },
});
