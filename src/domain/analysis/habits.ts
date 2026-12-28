import { AnalysisTx } from './types';

export interface Habits {
  /** Gasto médio em cada dia da semana (0 = domingo) */
  weekdays: number[];
  small: { count: number; totalCents: number };
}

/** Até este valor o gasto passa despercebido, mas somado pesa. */
export const SMALL_PURCHASE_CENTS = 3000;

/** Hábitos dos últimos `days` dias: em que dia da semana se gasta e quanto somam os gastos pequenos. */
export function getHabits(txs: AnalysisTx[], today: string, days: number): Habits {
  const [y, m, d] = today.split('-').map(Number);
  const totals = new Array<number>(7).fill(0);
  const occurrences = new Array<number>(7).fill(0);
  const weekdayOf = new Map<string, number>();
  for (let i = 0; i < days; i++) {
    const date = new Date(y, m - 1, d - i);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    weekdayOf.set(key, date.getDay());
    occurrences[date.getDay()]++;
  }

  const small = { count: 0, totalCents: 0 };
  for (const tx of txs) {
    if (tx.kind !== 'expense' || tx.isFixed || tx.isEvent) continue;
    const weekday = weekdayOf.get(tx.date.slice(0, 10));
    if (weekday === undefined) continue;
    totals[weekday] += tx.cents;
    if (tx.cents <= SMALL_PURCHASE_CENTS) {
      small.count++;
      small.totalCents += tx.cents;
    }
  }
  return { weekdays: totals.map((t, i) => (occurrences[i] ? Math.round(t / occurrences[i]) : 0)), small };
}
