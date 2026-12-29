import React, { useEffect, useRef, useState } from 'react';
import { StyleProp, StyleSheet, Text, TextInput, TextInputProps, TouchableOpacity, View, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, swatches } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatCentsToBRL, maskValue } from '../../utils/formatters';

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
  /**
   * Modo Privacidade: mostra a máscara até o usuário tocar no campo. O valor não muda
   * enquanto o campo não for revelado (salvar sem tocar mantém o valor atual).
   */
  concealed?: boolean;
  style?: StyleProp<ViewStyle>;
}

const MAX_CENTS = 99999999999;
/** Duração aproximada do slide de abertura do Modal no Android/iOS. */
const MODAL_SLIDE_MS = 350;

export interface ConcealedMoneyButtonProps {
  /** Nome do campo, para o leitor de tela */
  label: string;
  onReveal: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Campo de valor mascarado pelo Modo Privacidade: mostra "R$ ••••••" e só revela
 * (e deixa editar) depois do toque. Use no lugar do campo enquanto não for revelado.
 */
export const ConcealedMoneyButton: React.FC<ConcealedMoneyButtonProps> = ({
  label,
  onReveal,
  style,
}) => (
  <TouchableOpacity
    style={[styles.input, styles.concealedInput, style]}
    onPress={onReveal}
    activeOpacity={0.75}
    accessibilityRole="button"
    accessibilityLabel={`${label}: valor oculto. Toque para mostrar`}
  >
    <Text style={[styles.moneyInput, styles.concealedText]}>
      {maskValue(formatCentsToBRL(0), true)}
    </Text>
    <Ionicons name="eye-outline" size={layout.iconMd} color={colors.textMuted} />
  </TouchableOpacity>
);

/** Valor em reais digitado da direita para a esquerda (1, 2, 3 → R$ 1,23). */
export const MoneyField: React.FC<MoneyFieldProps> = ({
  label,
  hint,
  cents,
  onChangeCents,
  allowNegative = false,
  autoFocus,
  concealed = false,
  style,
}) => {
  const negative = cents < 0;
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [revealed, setRevealed] = useState(false);
  const hidden = concealed && !revealed;
  // autoFocus nativo dentro de folha (Modal com slide) foca sem abrir o teclado:
  // foca depois que a animação de abertura termina
  useEffect(() => {
    if (!autoFocus || hidden) return;
    const timer = setTimeout(() => inputRef.current?.focus(), MODAL_SLIDE_MS);
    return () => clearTimeout(timer);
  }, [autoFocus, hidden]);
  // Revelado pelo toque: abre o teclado no campo que acabou de aparecer
  useEffect(() => {
    if (revealed) inputRef.current?.focus();
  }, [revealed]);
  const handleChange = (text: string) => {
    const digits = text.replace(/\D/g, '');
    const value = Math.min(MAX_CENTS, digits ? parseInt(digits, 10) : 0);
    onChangeCents(negative ? -value : value);
  };

  if (hidden) {
    return (
      <Field label={label} hint="Toque para mostrar e editar" style={style}>
        <ConcealedMoneyButton label={label} onReveal={() => setRevealed(true)} />
      </Field>
    );
  }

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
  concealedInput: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  concealedText: {
    color: colors.textSecondary,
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
