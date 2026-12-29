import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { hasPhysicalKeyboard } from '../../constants/platform';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatCentsToBRL } from '../../utils/formatters';

export interface AmountInputHandle {
  /** Abre (ou reabre) o teclado numérico */
  focus: () => void;
  blur: () => void;
}

interface AmountInputProps {
  ref?: React.Ref<AmountInputHandle>;
  cents: number;
  onChangeCents: (cents: number) => void;
  label: string;
  /** Cor do valor e do cursor (verde para receita, por exemplo) */
  color?: string;
  /** Chamado quando o campo ganha foco (o Lançar rola para o topo) */
  onFocus?: () => void;
  /** Enter no computador */
  onSubmit?: () => void;
}

/**
 * Campo de valor no estilo de app de banco: os dígitos entram pela direita
 * (1, 2, 3, 4, 5 → R$ 123,45). O valor é desenhado em <Text>; um TextInput
 * invisível só captura o teclado, o que evita saltos de digitação no Android.
 */
export const AmountInput: React.FC<AmountInputProps> = ({
  ref,
  cents,
  onChangeCents,
  label,
  color = colors.textPrimary,
  onFocus,
  onSubmit,
}) => {
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const [cursorOn, setCursorOn] = useState(true);

  // blur() + requestAnimationFrame: reabre o teclado de forma confiável no Android
  const focus = useCallback(() => {
    const input = inputRef.current;
    if (!input) return;
    if (input.isFocused()) {
      input.blur();
      requestAnimationFrame(() => inputRef.current?.focus());
    } else {
      input.focus();
    }
  }, []);

  useImperativeHandle(ref, () => ({ focus, blur: () => inputRef.current?.blur() }), [focus]);

  // Cursor piscando enquanto o campo tem foco
  useEffect(() => {
    if (!focused) return;
    const interval = setInterval(() => setCursorOn((prev) => !prev), 530);
    return () => clearInterval(interval);
  }, [focused]);

  // Teclado fechado pelo botão voltar do Android: tira o foco para poder reabrir depois
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      inputRef.current?.blur();
      setFocused(false);
    });
    return () => sub.remove();
  }, []);

  const handleChangeText = (text: string) => {
    const digits = text.replace(/\D/g, '');
    onChangeCents(digits ? parseInt(digits, 10) : 0);
  };

  return (
    <Pressable
      style={[styles.card, focused && styles.cardFocused]}
      onPress={focus}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${formatCentsToBRL(cents)}. Toque para editar.`}
    >
      <View style={styles.header}>
        <Text style={styles.label}>{label}</Text>
        {cents > 0 ? (
          <TouchableOpacity
            style={styles.clear}
            onPress={() => {
              onChangeCents(0);
              focus();
            }}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Zerar valor"
          >
            <Ionicons name="close-circle-outline" size={layout.iconSm} color={colors.textMuted} />
            <Text style={styles.clearText}>Zerar</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.display}>
        <Text style={[styles.amount, { color }]} numberOfLines={1} adjustsFontSizeToFit>
          {formatCentsToBRL(cents)}
        </Text>
        {focused ? (
          <View style={[styles.cursor, { backgroundColor: color, opacity: cursorOn ? 1 : 0 }]} />
        ) : null}
      </View>

      <TextInput
        ref={inputRef}
        style={styles.hiddenInput}
        value={cents > 0 ? String(cents) : ''}
        onChangeText={handleChangeText}
        keyboardType="number-pad"
        onFocus={() => {
          setFocused(true);
          onFocus?.();
        }}
        onBlur={() => setFocused(false)}
        onSubmitEditing={hasPhysicalKeyboard ? onSubmit : undefined}
        caretHidden
        accessible={false}
        importantForAccessibility="no"
      />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing[7],
  },
  cardFocused: {
    borderColor: colors.primary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 20,
  },
  label: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  clear: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  clearText: {
    ...typography.text.caption,
    color: colors.textMuted,
  },
  display: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing[3],
  },
  amount: {
    ...typography.monetary.hero,
    flexShrink: 1,
  },
  cursor: {
    width: 2,
    height: 32,
    borderRadius: 1,
    marginLeft: spacing[2],
  },
  hiddenInput: {
    position: 'absolute',
    bottom: 0,
    width: 1,
    height: 1,
    opacity: 0.01, // 0 impede o foco em alguns Androids
  },
});
