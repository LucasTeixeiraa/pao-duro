import { monthsEndingAt, shiftMonth } from './months';
import { AnalysisTx, dayOf, firstMonthOf, monthOf } from './types';

interface ComparedValues {
  currentCents: number;
  /** Média dos meses anteriores, no mesmo trecho do mês */
  averageCents: number;
  diffCents: number;
  /** Mesmo mês do ano anterior; null quando ainda não havia lançamentos */
  lastYearCents: number | null;
}

export interface CategoryComparison extends ComparedValues {
  categoryId: string;
  categoryName: string;
  color: string;
  icon: string;
}

export interface MonthComparison {
  /** Mês em andamento: tudo é comparado só até este dia. null = mês inteiro */
  cutoffDay: number | null;
  hasHistory: boolean;
  /** Quantos meses entraram na média */
  historyMonths: number;
  rows: CategoryComparison[];
  total: ComparedValues;
}

const HISTORY_MONTHS = 6;

/** O que mudou: gasto do mês por categoria × média dos 6 meses anteriores × mesmo mês do ano passado. */
export function compareMonth(txs: AnalysisTx[], monthKey: string, today: string): MonthComparison {
  const cutoffDay = today.slice(0, 7) === monthKey ? Number(today.slice(8, 10)) : null;
  const first = firstMonthOf(txs);
  const history = monthsEndingAt(shiftMonth(monthKey, -1), HISTORY_MONTHS).filter((m) => first !== null && m >= first);
  const historySet = new Set(history);
  const lastYear = shiftMonth(monthKey, -12);
  const hasLastYear = first !== null && lastYear >= first;

  const groups = new Map<string, { sample: AnalysisTx; current: number; history: number; lastYear: number }>();
  for (const tx of txs) {
    if (tx.kind !== 'expense' || (cutoffDay !== null && dayOf(tx) > cutoffDay)) continue;
    const month = monthOf(tx);
    const inHistory = historySet.has(month);
    if (month !== monthKey && !inHistory && month !== lastYear) continue;
    let group = groups.get(tx.categoryId);
    if (!group) groups.set(tx.categoryId, (group = { sample: tx, current: 0, history: 0, lastYear: 0 }));
    if (month === monthKey) group.current += tx.cents;
    else if (inHistory) group.history += tx.cents;
    else group.lastYear += tx.cents;
    if (tx.date > group.sample.date) group.sample = tx;
  }

  const compare = (current: number, historyTotal: number, lastYearTotal: number): ComparedValues => {
    const averageCents = history.length > 0 ? Math.round(historyTotal / history.length) : 0;
    return {
      currentCents: current,
      averageCents,
      diffCents: current - averageCents,
      lastYearCents: hasLastYear ? lastYearTotal : null,
    };
  };

  const all = [...groups.values()];
  const sum = (pick: (g: (typeof all)[number]) => number) => all.reduce((acc, g) => acc + pick(g), 0);
  return {
    cutoffDay,
    hasHistory: history.length > 0,
    historyMonths: history.length,
    rows: all
      .map((g) => ({
        categoryId: g.sample.categoryId,
        categoryName: g.sample.categoryName,
        color: g.sample.color,
        icon: g.sample.icon,
        ...compare(g.current, g.history, g.lastYear),
      }))
      .filter((r) => r.currentCents > 0 || r.averageCents > 0)
      .sort((a, b) => Math.abs(b.diffCents) - Math.abs(a.diffCents)),
    total: compare(sum((g) => g.current), sum((g) => g.history), sum((g) => g.lastYear)),
  };
}
