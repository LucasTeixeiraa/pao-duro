import { monthsEndingAt } from './months';
import { AnalysisTx, monthOf } from './types';

export interface TrendMonth {
  month: string;
  expenseCents: number;
  incomeCents: number;
}

/** Totais por mês, com zero nos meses vazios; `categoryId` filtra uma categoria. */
export function getTrend(txs: AnalysisTx[], endMonth: string, count: number, categoryId?: string): TrendMonth[] {
  const months = new Map<string, TrendMonth>(
    monthsEndingAt(endMonth, count).map((month) => [month, { month, expenseCents: 0, incomeCents: 0 }])
  );
  for (const tx of txs) {
    if (categoryId && tx.categoryId !== categoryId) continue;
    const entry = months.get(monthOf(tx));
    if (!entry) continue;
    if (tx.kind === 'income') entry.incomeCents += tx.cents;
    else entry.expenseCents += tx.cents;
  }
  return [...months.values()];
}

export interface SavingsRate {
  month: string;
  /** Quanto da renda sobrou, em %; null sem renda no período */
  pct: number | null;
}

const WINDOW = 3;

/** Taxa de poupança com janela de 3 meses: 13º e IPVA não viram altos e baixos falsos. */
export function getSavingsRates(txs: AnalysisTx[], endMonth: string, count: number): SavingsRate[] {
  const all = getTrend(txs, endMonth, count + WINDOW - 1);
  return all.slice(WINDOW - 1).map((entry, i) => {
    const window = all.slice(i, i + WINDOW);
    const income = window.reduce((sum, m) => sum + m.incomeCents, 0);
    const expense = window.reduce((sum, m) => sum + m.expenseCents, 0);
    return { month: entry.month, pct: income > 0 ? ((income - expense) / income) * 100 : null };
  });
}
