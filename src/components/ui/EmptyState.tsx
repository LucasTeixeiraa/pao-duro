import React from 'react';
import {
  ActivityIndicator,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button } from './Button';

type StateVariant = 'empty' | 'loading' | 'error';

export interface EmptyStateProps {
  /** `empty`: sem dados · `loading`: carregando · `error`: falha ao carregar */
  variant?: StateVariant;
  title: string;
  description?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  /** Botão de ação (ex.: "Adicionar conta", "Tentar novamente") */
  actionLabel?: string;
  onAction?: () => void;
  /** Versão menor, para usar dentro de cards */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

const defaults: Record<
  StateVariant,
  { icon: React.ComponentProps<typeof Ionicons>['name']; tint: string; soft: string }
> = {
  empty: { icon: 'file-tray-outline', tint: colors.textSecondary, soft: colors.surfaceElevated },
  loading: { icon: 'hourglass-outline', tint: colors.primary, soft: colors.primarySoft },
  error: { icon: 'alert-circle-outline', tint: colors.danger, soft: colors.dangerSoft },
};

/**
 * Estado de tela ou de seção: vazio, carregando ou erro.
 * Toda lista e todo bloco que depende de dados deve cobrir os três.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  variant = 'empty',
  title,
  description,
  icon,
  actionLabel,
  onAction,
  compact = false,
  style,
}) => {
  const d = defaults[variant];
  const bubble = compact ? 44 : 64;

  return (
    <View
      style={[styles.container, compact && styles.containerCompact, style]}
      accessibilityRole={variant === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion={variant === 'empty' ? undefined : 'polite'}
    >
      <View
        style={[
          styles.bubble,
          { width: bubble, height: bubble, backgroundColor: d.soft },
        ]}
      >
        {variant === 'loading' ? (
          <ActivityIndicator color={d.tint} />
        ) : (
          <Ionicons name={icon ?? d.icon} size={compact ? 22 : 30} color={d.tint} />
        )}
      </View>

      <Text style={styles.title}>{title}</Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}

      {actionLabel && onAction && variant !== 'loading' ? (
        <View style={styles.action}>
          <Button
            label={actionLabel}
            onPress={onAction}
            variant={variant === 'error' ? 'secondary' : 'primary'}
            size={compact ? 'sm' : 'md'}
          />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing[20],
    paddingHorizontal: spacing[12],
  },
  containerCompact: {
    paddingVertical: spacing[8],
    paddingHorizontal: spacing[8],
  },
  bubble: {
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing[6],
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  description: {
    ...typography.text.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing[2],
    maxWidth: 300,
  },
  action: {
    marginTop: spacing[8],
  },
});
