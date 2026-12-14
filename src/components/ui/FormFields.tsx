import React, { useEffect, useRef } from 'react';
import { StyleProp, StyleSheet, Text, TextInput, TextInputProps, TouchableOpacity, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, swatches } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatCentsToBRL } from '../../utils/formatters';

// ─── Rótulo + conteúdo ───────────────────────────────────────────────────────

export interface FieldProps {
  label: string;
  /** Texto de apoio abaixo do campo */
  hint?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Bloco "rótulo em cima, campo embaixo" usado em todos os formulários. */
export const Field: React.FC<FieldProps> = ({ label, hint, children, style }) => (
  <View style={[styles.field, style]}>
    <Text style={styles.label}>{label}</Text>
    {children}
    {hint ? <Text style={styles.hint}>{hint}</Text> : null}
  </View>
);

// ─── Texto ───────────────────────────────────────────────────────────────────

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  hint?: string;
  style?: StyleProp<ViewStyle>;
}

export const TextField: React.FC<TextFieldProps> = ({ label, hint, style, ...inputProps }) => (
  <Field label={label} hint={hint} style={style}>
    <TextInput
      style={styles.input}
      placeholderTextColor={colors.textMuted}
      accessibilityLabel={label}
      {...inputProps}
    />
  </Field>
);

// ─── Dinheiro ────────────────────────────────────────────────────────────────

export interface MoneyFieldProps {
  label: string;
  hint?: string;
  cents: number;
  onChangeCents: (cents: number) => void;
  /** Aceita valor negativo (ex.: saldo de conta no vermelho) com um botão +/− */
  allowNegative?: boolean;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
}

const MAX_CENTS = 99999999999;
/** Duração aproximada do slide de abertura do Modal no Android/iOS. */
const MODAL_SLIDE_MS = 350;

/** Valor em reais digitado da direita para a esquerda (1, 2, 3 → R$ 1,23). */
export const MoneyField: React.FC<MoneyFieldProps> = ({
  label,
  hint,
  cents,
  onChangeCents,
  allowNegative = false,
  autoFocus,
  style,
}) => {
  const negative = cents < 0;
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  // autoFocus nativo dentro de folha (Modal com slide) foca sem abrir o teclado:
  // foca depois que a animação de abertura termina
  useEffect(() => {
    if (!autoFocus) return;
    const timer = setTimeout(() => inputRef.current?.focus(), MODAL_SLIDE_MS);
    return () => clearTimeout(timer);
  }, [autoFocus]);
  const handleChange = (text: string) => {
    const digits = text.replace(/\D/g, '');
    const value = Math.min(MAX_CENTS, digits ? parseInt(digits, 10) : 0);
    onChangeCents(negative ? -value : value);
  };

  return (
    <Field label={label} hint={hint} style={style}>
      <View style={styles.moneyRow}>
        {allowNegative ? (
          <TouchableOpacity
            style={styles.signButton}
            onPress={() => onChangeCents(-cents)}
            accessibilityRole="button"
            accessibilityLabel={negative ? 'Tornar o valor positivo' : 'Tornar o valor negativo'}
          >
            <Ionicons
              name={negative ? 'remove' : 'add'}
              size={layout.iconMd}
              color={negative ? colors.expense : colors.income}
            />
          </TouchableOpacity>
        ) : null}
        <TextInput
          style={[styles.input, styles.moneyInput, negative && { color: colors.expense }]}
          value={formatCentsToBRL(Math.abs(cents))}
          onChangeText={handleChange}
          ref={inputRef}
          keyboardType="number-pad"
          accessibilityLabel={label}
        />
      </View>
    </Field>
  );
};

// ─── Cor ─────────────────────────────────────────────────────────────────────

export interface ColorSwatchesProps {
  label?: string;
  value: string;
  onChange: (color: string) => void;
}

/** Paleta de cores para contas, caixinhas e cartões. */
export const ColorSwatches: React.FC<ColorSwatchesProps> = ({ label = 'Cor', value, onChange }) => (
  <Field label={label}>
    <View style={styles.swatches}>
      {swatches.map((color) => {
        const selected = color.toLowerCase() === value.toLowerCase();
        return (
          <TouchableOpacity
            key={color}
            style={[styles.swatch, { backgroundColor: color }, selected && styles.swatchSelected]}
            onPress={() => onChange(color)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`Cor ${color}`}
          >
            {selected ? <Ionicons name="checkmark" size={layout.iconSm} color={colors.onAccent} /> : null}
          </TouchableOpacity>
        );
      })}
    </View>
  </Field>
);

const styles = StyleSheet.create({
  field: {
    gap: spacing[3],
  },
  label: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  hint: {
    ...typography.text.caption,
    color: colors.textMuted,
  },
  input: {
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
    color: colors.textPrimary,
    ...typography.text.body,
  },
  moneyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  moneyInput: {
    flex: 1,
    ...typography.monetary.subtitle,
  },
  signButton: {
    width: layout.touchTarget,
    height: layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  swatches: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[5],
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.transparent,
  },
  swatchSelected: {
    borderColor: colors.textPrimary,
  },
});
