import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Card, Switch } from '../ui';

export interface SettingsRowProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  /** Cor do ícone (padrão: primária) */
  color?: string;
  label: string;
  description?: string;
  /** Etiqueta à direita (contador, estado) */
  badge?: string;
  badgeColor?: string;
  /** Linha navegável: mostra a seta */
  onPress?: () => void;
  /** Linha com interruptor */
  switchValue?: boolean;
  onSwitchChange?: (value: boolean) => void;
  /** Conteúdo próprio à direita, no lugar da seta */
  trailing?: React.ReactNode;
  /** Ação destrutiva: rótulo em vermelho */
  danger?: boolean;
  /** Desenha a divisória inferior (todas menos a última do grupo) */
  divider?: boolean;
}

/** Linha de Ajustes: ícone, rótulo, descrição e uma ação (navegar ou ligar/desligar). */
export const SettingsRow: React.FC<SettingsRowProps> = ({
  icon,
  color = colors.primary,
  label,
  description,
  badge,
  badgeColor = colors.textSecondary,
  onPress,
  switchValue,
  onSwitchChange,
  trailing,
  danger = false,
  divider = false,
}) => {
  const tint = danger ? colors.danger : color;
  const content = (
    <>
      <View style={[styles.icon, { backgroundColor: withAlpha(tint, 0.16) }]}>
        <Ionicons name={icon} size={layout.iconMd} color={tint} />
      </View>
      <View style={styles.texts}>
        <Text style={[styles.label, danger && { color: colors.danger }]} numberOfLines={1}>
          {label}
        </Text>
        {description ? (
          <Text style={styles.description} numberOfLines={2}>
            {description}
          </Text>
        ) : null}
      </View>
      {badge ? (
        <View style={[styles.badge, { backgroundColor: withAlpha(badgeColor, 0.16) }]}>
          <Text style={[styles.badgeText, { color: badgeColor }]}>{badge}</Text>
        </View>
      ) : null}
      {trailing}
      {onSwitchChange ? (
        <Switch
          value={Boolean(switchValue)}
          onValueChange={onSwitchChange}
          trackColor={{ false: colors.border, true: colors.primaryDark }}
          thumbColor={switchValue ? colors.primaryLight : colors.textMuted}
          accessibilityLabel={label}
        />
      ) : onPress && !trailing ? (
        <Ionicons name="chevron-forward" size={layout.iconSm} color={colors.textMuted} />
      ) : null}
    </>
  );
  const rowStyle = [styles.row, divider && styles.divider];

  if (!onPress) {
    return <View style={rowStyle}>{content}</View>;
  }
  return (
    <TouchableOpacity
      style={rowStyle}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={description ? `${label}. ${description}` : label}
    >
      {content}
    </TouchableOpacity>
  );
};

/** Grupo de linhas de Ajustes com título. */
export const SettingsGroup: React.FC<{
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, right, children }) => (
  <View>
    <View style={styles.groupHeader}>
      <Text style={styles.groupTitle} accessibilityRole="header">
        {title}
      </Text>
      {right}
    </View>
    <Card variant="default" padding="none">
      {children}
    </Card>
  </View>
);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    minHeight: layout.rowMinHeight,
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing[5],
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
  },
  label: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  description: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  badge: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: radius.full,
  },
  badgeText: {
    ...typography.text.caption,
    fontWeight: typography.weight.bold,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 32,
    marginBottom: spacing[3],
  },
  groupTitle: {
    ...typography.text.overline,
    color: colors.textSecondary,
  },
});
