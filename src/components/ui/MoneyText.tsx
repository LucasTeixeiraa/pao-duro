import React from 'react';
import { StyleProp, Text, TextProps, TextStyle } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { typography } from '../../theme/typography';
import { formatMoneyDisplay } from '../../utils/moneyDisplay';

export type MoneyVariant = keyof typeof typography.monetary;

export interface MoneyTextProps extends Omit<TextProps, 'children' | 'style'> {
  /** Valor em reais (para centavos, converta com `fromCents(cents)`). */
  value: number;
  /** Preset tipográfico monetário (já inclui `tabular-nums`). */
  variant?: MoneyVariant;
  /** Prefixo exibido antes do valor e ocultado no Modo Privacidade (ex.: `"+ "` ou `"−"`). */
  prefix?: string;
  /** Sufixo exibido após o valor/máscara (ex.: `"/dia"`, `"/mês"`). */
  suffix?: string;
  /** Formata com sinal explícito (`+R$ X` / `−R$ X` / `R$ 0,00`), ocultando o sinal na privacidade. */
  signed?: boolean;
  /** Sobrescreve o Modo Privacidade global do contexto quando informado. */
  privacy?: boolean;
  /** Cor opcional do texto. */
  color?: string;
  style?: StyleProp<TextStyle>;
}

/**
 * Texto monetário único do Pão Duro.
 * Centraliza a formatação BRL, o alinhamento `tabular-nums` e a máscara do Modo Privacidade.
 */
export const MoneyText: React.FC<MoneyTextProps> = ({
  value,
  variant,
  prefix,
  suffix,
  signed = false,
  privacy,
  color,
  style,
  ...rest
}) => {
  const { isPrivacyMode } = useFinancial();
  const isPrivacy = privacy ?? isPrivacyMode;

  const display = formatMoneyDisplay({ value, prefix, suffix, signed, privacy: isPrivacy });

  return (
    <Text
      style={[
        variant ? typography.monetary[variant] : typography.tabular,
        color ? { color } : null,
        style,
      ]}
      {...rest}
    >
      {display}
    </Text>
  );
};
