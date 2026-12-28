import { monthsEndingAt, shiftMonth } from './months';
import { AnalysisTx, firstMonthOf, monthOf } from './types';

/** Um gasto que ficou acima do normal nos últimos meses. */
export interface SavingOpportunity {
  categoryId: string;
  categoryName: string;
  color: string;
  icon: string;
  subcategory: string | null;
  /** Mês típico (mediana dos meses anteriores, contando os zerados) */
  typicalCents: number;
  /** Média dos 3 últimos meses completos */
  recentCents: number;
  /** Quanto passou do típico, por mês */
  excessCents: number;
  yearlyCents: number;
}

const RECENT_MONTHS = 3;
const HISTORY_MONTHS = 12;
const MIN_HISTORY_MONTHS = 3;
/** Abaixo disso por mês não vale o esforço de mudar um hábito */
const MIN_EXCESS_CENTS = 2000;
const MIN_EXCESS_RATIO = 0.15;

const average = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) / values.length);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * Onde economizar: subcategorias cujo gasto dos 3 últimos meses completos passou do
 * mês típico. Compara em reais, não em %, para um lanche que dobrou não vir antes do
 * mercado. Precisa ter subido em 2 dos 3 meses: um mês fora da curva não é hábito.
 * Fixas ficam de fora (têm o próprio quadro de compromissos), e viagens e eventos também.
 */
export function findSavingOpportunities(
  txs: AnalysisTx[],
  lastCompleteMonth: string
): { items: SavingOpportunity[]; totalCents: number; hasHistory: boolean } {
  const recent = monthsEndingAt(lastCompleteMonth, RECENT_MONTHS);
  const first = firstMonthOf(txs);
  const history = monthsEndingAt(shiftMonth(lastCompleteMonth, -RECENT_MONTHS), HISTORY_MONTHS).filter(
    (m) => first !== null && m >= first
  );
  if (history.length < MIN_HISTORY_MONTHS) return { items: [], totalCents: 0, hasHistory: false };

  const groups = new Map<string, { sample: AnalysisTx; byMonth: Map<string, number> }>();
  for (const tx of txs) {
    if (tx.kind !== 'expense' || tx.isFixed || tx.isEvent) continue;
    const key = `${tx.categoryId}|${tx.subcategory ?? ''}`;
    let group = groups.get(key);
    if (!group) groups.set(key, (group = { sample: tx, byMonth: new Map() }));
    const month = monthOf(tx);
    group.byMonth.set(month, (group.byMonth.get(month) ?? 0) + tx.cents);
    if (tx.date > group.sample.date) group.sample = tx;
  }

  const items: SavingOpportunity[] = [];
  for (const { sample, byMonth } of groups.values()) {
    const recentValues = recent.map((m) => byMonth.get(m) ?? 0);
    const typicalCents = median(history.map((m) => byMonth.get(m) ?? 0));
    const recentCents = average(recentValues);
    const excessCents = recentCents - typicalCents;
    if (excessCents < Math.max(MIN_EXCESS_CENTS, typicalCents * MIN_EXCESS_RATIO)) continue;
    if (recentValues.filter((v) => v > typicalCents).length < 2) continue;
    items.push({
      categoryId: sample.categoryId,
      categoryName: sample.categoryName,
      color: sample.color,
      icon: sample.icon,
      subcategory: sample.subcategory,
      typicalCents,
      recentCents,
      excessCents,
      yearlyCents: excessCents * 12,
    });
  }
  items.sort((a, b) => b.excessCents - a.excessCents);
  return { items, totalCents: items.reduce((sum, i) => sum + i.excessCents, 0), hasHistory: true };
}

export interface CategoryAverage {
  categoryId: string;
  categoryName: string;
  color: string;
  icon: string;
  averageCents: number;
}

/** Gasto médio por categoria nos 3 últimos meses completos, do maior para o menor. */
export function monthlyAverages(txs: AnalysisTx[], lastCompleteMonth: string): CategoryAverage[] {
  const months = new Set(monthsEndingAt(lastCompleteMonth, RECENT_MONTHS));
  const totals = new Map<string, { sample: AnalysisTx; cents: number }>();
  for (const tx of txs) {
    if (tx.kind !== 'expense' || tx.isEvent || !months.has(monthOf(tx))) continue;
    const entry = totals.get(tx.categoryId);
    if (entry) entry.cents += tx.cents;
    else totals.set(tx.categoryId, { sample: tx, cents: tx.cents });
  }
  return [...totals.values()]
    .map(({ sample, cents }) => ({
      categoryId: sample.categoryId,
      categoryName: sample.categoryName,
      color: sample.color,
      icon: sample.icon,
      averageCents: Math.round(cents / RECENT_MONTHS),
    }))
    .sort((a, b) => b.averageCents - a.averageCents);
}

/** "Se eu cortar X% disto": quanto sobra por mês e por ano. */
export function simulateCut(monthlyCents: number, pct: number): { monthlyCents: number; yearlyCents: number } {
  const saved = Math.round((monthlyCents * pct) / 100);
  return { monthlyCents: saved, yearlyCents: saved * 12 };
}
