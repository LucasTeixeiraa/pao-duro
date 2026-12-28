import { Transaction } from '../types';
import { toCents } from '../utils/currencyMath';

/**
 * Parte do usuário em um lançamento, em centavos (dividido usa o percentual próprio
 * ou o do mês).
 */
export function myShareCents(
  tx: Pick<Transaction, 'amount' | 'isShared' | 'customMyWeightPct'>,
  monthMyWeightPct: number
): number {
  const cents = toCents(tx.amount);
  if (!tx.isShared) return cents;
  const pct = Math.max(0, Math.min(100, tx.customMyWeightPct ?? monthMyWeightPct));
  return Math.round(cents * (pct / 100));
}
