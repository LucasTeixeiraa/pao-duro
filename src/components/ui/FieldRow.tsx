import React from 'react';
import { StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

export interface FieldRowProps {
  /** Nome do campo (ex.: "Categoria") */
  label: string;
  /** Valor escolhido; sem valor mostra `placeholder` */
  value?: string;
  placeholder?: string;
  /** Texto de apoio abaixo do valor (ex.: saldo da conta) */
  hint?: string;
  icon?: string;
  /** Família do ícone: categorias usam Material; o resto, Ionicons */
  iconFamily?: 'ionicons' | 'material';
  color?: string;
  onPress?: () => void;
  /** Conteúdo à direita no lugar da seta */
  trailing?: React.ReactNode;
  /** Desenha a linha divisória inferior (use em todas menos a última do grupo) */
  divider?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Linha de formulário "campo → valor": toque abre um seletor.
 * Agrupe várias dentro de um <Card variant="default" padding="none">.
 */
export const FieldRow: React.FC<FieldRowProps> = ({
  label,
  value,
  placeholder = 'Selecionar',
  hint,
  icon,
  iconFamily = 'ionicons',
  color = colors.primary,
  onPress,
  trailing,
  divider = false,
  style,
}) => {
  const content = (
    <>
      {icon ? (
        <View style={[styles.iconBubble, { backgroundColor: withAlpha(color, 0.16) }]}>
          {iconFamily === 'material' ? (
            <MaterialIcons
              name={icon as React.ComponentProps<typeof MaterialIcons>['name']}
              size={layout.iconMd}
              color={color}
            />
          ) : (
            <Ionicons
              name={icon as React.ComponentProps<typeof Ionicons>['name']}
              size={layout.iconMd}
              color={color}
            />
          )}
        </View>
      ) : null}
      <View style={styles.texts}>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        <Text style={[styles.value, !value && styles.placeholder]} numberOfLines={1}>
          {value || placeholder}
        </Text>
        {hint ? (
          <Text style={styles.hint} numberOfLines={1}>
            {hint}
          </Text>
        ) : null}
      </View>
      {trailing ??
        (onPress ? (
          <Ionicons name="chevron-forward" size={layout.iconSm} color={colors.textMuted} />
        ) : null)}
    </>
  );
  const rowStyle = [styles.row, divider && styles.divider, style];

  if (!onPress) {
    return <View style={rowStyle}>{content}</View>;
  }
  return (
    <TouchableOpacity
      style={rowStyle}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value || placeholder}`}
    >
      {content}
    </TouchableOpacity>
  );
};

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
  iconBubble: {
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
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  value: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  placeholder: {
    color: colors.textMuted,
  },
  hint: {
    ...typography.text.caption,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
});
