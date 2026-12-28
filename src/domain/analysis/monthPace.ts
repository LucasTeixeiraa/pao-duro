import { daysInMonth, monthsEndingAt, shiftMonth } from './months';
import { AnalysisTx, dayOf, firstMonthOf, monthOf } from './types';

export interface MonthPace {
  /** Gasto acumulado do dia 1 até hoje (ou até o fim, num mês encerrado) */
  current: number[];
  /** Acumulado médio dos meses anteriores em cada dia do mês; vazio sem histórico */
  typical: number[];
  /** Hoje × o mesmo dia de um mês típico (positivo = gastando mais) */
  diffCents: number | null;
}

const HISTORY_MONTHS = 6;

/** Ritmo do mês: quanto já foi gasto, dia a dia, contra um mês típico. */
export function getMonthPace(txs: AnalysisTx[], monthKey: string, today: string): MonthPace {
  const days = daysInMonth(monthKey);
  const thisMonth = today.slice(0, 7);
  const lastDay = monthKey === thisMonth ? Number(today.slice(8, 10)) : monthKey > thisMonth ? 0 : days;
  const first = firstMonthOf(txs);
  const history = monthsEndingAt(shiftMonth(monthKey, -1), HISTORY_MONTHS).filter((m) => first !== null && m >= first);
  const historySet = new Set(history);

  const currentByDay = new Array<number>(days).fill(0);
  const historyByDay = new Array<number>(days).fill(0);
  for (const tx of txs) {
    if (tx.kind !== 'expense') continue;
    const month = monthOf(tx);
    // Dia 31 num mês de 30 entra no último dia, para o total fechar
    const index = Math.min(dayOf(tx), days) - 1;
    if (month === monthKey) currentByDay[index] += tx.cents;
    else if (historySet.has(month)) historyByDay[index] += tx.cents;
  }

  const accumulate = (values: number[]) => {
    let sum = 0;
    return values.map((v) => (sum += v));
  };
  const current = accumulate(currentByDay).slice(0, lastDay);
  const typical = history.length > 0 ? accumulate(historyByDay).map((v) => Math.round(v / history.length)) : [];
  return {
    current,
    typical,
    diffCents: typical.length > 0 && lastDay > 0 ? current[lastDay - 1] - typical[lastDay - 1] : null,
  };
}
