import { fromCents, toCents } from './currencyMath';
import { formatCurrency, maskValue } from './formatters';

export interface MoneyDisplayOptions {
  /** Valor em reais. */
  value: number;
  /** Prefixo exibido antes do valor e ocultado no Modo Privacidade. */
  prefix?: string;
  /** Sufixo exibido após o valor/máscara (ex.: `"/dia"`). */
  suffix?: string;
  /** Sinal explícito (`+R$ X` / `−R$ X` / `R$ 0,00`). */
  signed?: boolean;
  /** Modo Privacidade: substitui valor, sinal e prefixo pela máscara. */
  privacy?: boolean;
}

/**
 * Texto exibido pelo `<MoneyText>` (função pura, testável sem React).
 * O sinal é decidido em centavos inteiros para que ruído de ponto flutuante
 * (ex.: `0.1 + 0.2 - 0.3`) não apareça como `−R$ 0,00`.
 */
export function formatMoneyDisplay({
  value,
  prefix,
  suffix,
  signed = false,
  privacy = false,
}: MoneyDisplayOptions): string {
  const cents = toCents(value);
  const formatted = signed
    ? `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${formatCurrency(fromCents(Math.abs(cents)))}`
    : `${prefix ?? ''}${formatCurrency(fromCents(cents))}`;
  return `${maskValue(formatted, privacy)}${suffix ?? ''}`;
}
