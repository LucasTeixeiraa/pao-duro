import { Transaction } from '../../types';
import { isExpenseClassification } from '../../utils/classification';
import { toCents } from '../../utils/currencyMath';
import { isPaidWithReceivedMoney } from '../household/funding';
import { myShareCents } from '../myShare';

/** Lançamento enxuto para as análises: só receita e despesa, em centavos. */
export interface AnalysisTx {
  /** "AAAA-MM-DD…" */
  date: string;
  cents: number;
  kind: 'income' | 'expense';
  isFixed: boolean;
  /** Gasto de viagem ou evento: conta no total, mas não é hábito */
  isEvent?: boolean;
  categoryId: string;
  categoryName: string;
  color: string;
  icon: string;
  subcategory: string | null;
}

/**
 * Lançamentos que contam nas análises. Transferência e ajuste de saldo ficam de fora.
 *
 * @param myWeightPct peso do usuário na visão "Sua parte"; null conta o valor cheio
 */
export function toAnalysisTxs(transactions: Transaction[], myWeightPct: number | null): AnalysisTx[] {
  const out: AnalysisTx[] = [];
  for (const tx of transactions) {
    const isIncome = tx.classification === 'receita';
    if (!isIncome && !isExpenseClassification(tx.classification)) continue;
    if (isPaidWithReceivedMoney(tx)) continue;
    out.push({
      date: tx.date,
      cents: isIncome || myWeightPct === null ? toCents(tx.amount) : myShareCents(tx, myWeightPct),
      kind: isIncome ? 'income' : 'expense',
      isFixed: tx.classification === 'despesa_fixa',
      isEvent: Boolean(tx.eventId),
      categoryId: tx.categoryId,
      categoryName: tx.categoryName,
      color: tx.categoryColor,
      icon: tx.categoryIcon,
      subcategory: tx.subcategory ?? null,
    });
  }
  return out;
}

export const monthOf = (tx: { date: string }): string => tx.date.slice(0, 7);
export const dayOf = (tx: { date: string }): number => Number(tx.date.slice(8, 10));

/** Mês do lançamento mais antigo ("AAAA-MM"), ou null sem lançamentos. */
export function firstMonthOf(txs: AnalysisTx[]): string | null {
  let first: string | null = null;
  for (const tx of txs) {
    const month = monthOf(tx);
    if (first === null || month < first) first = month;
  }
  return first;
}
