import { Transaction } from '../../types';
import { isExpenseClassification } from '../../utils/classification';
import { fromCents, toCents } from '../../utils/currencyMath';
import { normalizeText } from '../../utils/text';

/** Teto combinado para a casa: geral (`HOUSE_TOTAL_KEY`) ou de uma categoria. */
export interface HouseBudget {
  /** Mesma chave nos dois aparelhos: os ids das categorias são diferentes em cada um */
  key: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  updatedAt: number;
}

export const HOUSE_TOTAL_KEY = 'total';
export const houseCategoryKey = (categoryName: string): string => `cat:${normalizeText(categoryName)}`;

export interface HouseBudgetLine extends HouseBudget {
  spent: number;
  /** Negativo = passou do teto */
  remaining: number;
  usedPct: number;
}

export interface HouseBudgetStatus {
  /** Tudo que a casa gastou no mês, com ou sem teto */
  spent: number;
  paidByMe: number;
  paidByPartner: number;
  /** null = ainda não há teto geral */
  total: HouseBudgetLine | null;
  /** Categorias com teto, a mais apertada primeiro */
  categories: HouseBudgetLine[];
  /** Quanto dá para gastar por dia até o fim do mês; null fora do mês corrente ou sem teto geral */
  perDay: number | null;
  daysLeft: number | null;
}

const usedPct = (spentC: number, limitC: number) => (limitC > 0 ? Math.round((spentC / limitC) * 100) : 0);

/** Dias que faltam no mês, contando hoje; null se `today` não é deste mês. */
function daysLeftIn(monthKey: string, today: string): number | null {
  if (today.slice(0, 7) !== monthKey) return null;
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(year, month, 0).getDate() - Number(today.slice(8, 10)) + 1;
}

/**
 * Orçamento da casa no mês: soma cheia dos gastos em comum, não importa quem pagou nem
 * com qual dinheiro. Tudo em centavos.
 */
export function computeHouseBudget(input: {
  budgets: HouseBudget[];
  transactions: Pick<Transaction, 'amount' | 'date' | 'classification' | 'isShared' | 'paidBy' | 'categoryName'>[];
  /** 'YYYY-MM' */
  monthKey: string;
  /** 'YYYY-MM-DD' */
  today: string;
}): HouseBudgetStatus {
  const { budgets, transactions, monthKey, today } = input;
  let mineC = 0;
  let partnerC = 0;
  const byCategory = new Map<string, number>();
  for (const tx of transactions) {
    if (!tx.isShared || !isExpenseClassification(tx.classification) || !tx.date.startsWith(monthKey)) continue;
    const cents = toCents(tx.amount);
    if (tx.paidBy === 'partner') partnerC += cents;
    else mineC += cents;
    const key = houseCategoryKey(tx.categoryName);
    byCategory.set(key, (byCategory.get(key) ?? 0) + cents);
  }

  const line = (budget: HouseBudget, spentC: number): HouseBudgetLine => {
    const limitC = toCents(budget.amount);
    return { ...budget, spent: fromCents(spentC), remaining: fromCents(limitC - spentC), usedPct: usedPct(spentC, limitC) };
  };

  const totalBudget = budgets.find((b) => b.key === HOUSE_TOTAL_KEY);
  const total = totalBudget ? line(totalBudget, mineC + partnerC) : null;
  const daysLeft = daysLeftIn(monthKey, today);

  return {
    spent: fromCents(mineC + partnerC),
    paidByMe: fromCents(mineC),
    paidByPartner: fromCents(partnerC),
    total,
    categories: budgets
      .filter((b) => b.key !== HOUSE_TOTAL_KEY)
      .map((b) => line(b, byCategory.get(b.key) ?? 0))
      .sort((a, b) => b.usedPct - a.usedPct || a.name.localeCompare(b.name, 'pt-BR')),
    // Arredonda para baixo: gastar isso por dia nunca passa do teto
    perDay:
      total && daysLeft ? fromCents(Math.max(0, Math.floor(toCents(total.remaining) / daysLeft))) : null,
    daysLeft,
  };
}
