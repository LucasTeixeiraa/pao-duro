import type { FixedExpense, Transaction } from '../../types';
import { isExpenseClassification } from '../../utils/classification';
import { toCents } from '../../utils/currencyMath';
import { normalizeText } from '../../utils/text';

export interface FixedCandidate {
  key: string;
  title: string;
  /** Valor do lançamento mais recente */
  amountCents: number;
  dueDay: number;
  /** Em quantos dos últimos 4 meses apareceu */
  months: number;
  sample: Transaction;
}

export interface FixedPriceIncrease {
  fixedExpenseId: string;
  title: string;
  previousCents: number;
  currentCents: number;
  date: string;
}

const MIN_MONTHS = 3;
/** Variação aceita entre os valores para ainda parecer a mesma conta */
const STABLE_RATIO = 0.15;

function lastMonths(today: string, count: number): string[] {
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(y, m - 1 - i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
}

/** Gastos que se repetem todo mês com valor parecido e ainda não viraram fixa. */
export function detectFixedCandidates(transactions: Transaction[], fixedExpenses: FixedExpense[], today: string): FixedCandidate[] {
  const window = new Set(lastMonths(today, 4));
  const known = new Set(fixedExpenses.map((fe) => normalizeText(fe.title)));
  const groups = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    if (!isExpenseClassification(tx.classification) || tx.isFixed || tx.fixedExpenseId || tx.installmentGroupId) continue;
    if (!window.has(tx.date.slice(0, 7))) continue;
    const key = normalizeText(tx.title);
    if (!key || known.has(key)) continue;
    groups.set(key, [...(groups.get(key) ?? []), tx]);
  }

  const result: FixedCandidate[] = [];
  for (const [key, list] of groups) {
    const months = new Set(list.map((t) => t.date.slice(0, 7)));
    // Mais de uma por mês é gasto frequente (mercado, app de corrida), não conta fixa
    if (months.size < MIN_MONTHS || list.length !== months.size) continue;
    const amounts = list.map((t) => toCents(t.amount));
    const min = Math.min(...amounts);
    const max = Math.max(...amounts);
    if (max - min > max * STABLE_RATIO) continue;
    const latest = [...list].sort((a, b) => b.date.localeCompare(a.date))[0];
    result.push({
      key,
      title: latest.title,
      amountCents: toCents(latest.amount),
      dueDay: Number(latest.date.slice(8, 10)),
      months: months.size,
      sample: latest,
    });
  }
  return result.sort((a, b) => b.amountCents - a.amountCents);
}

/** Fixas cujo último lançamento veio mais caro que o cadastro (> 5% e > R$ 2). */
export function detectFixedPriceIncreases(transactions: Transaction[], fixedExpenses: FixedExpense[]): FixedPriceIncrease[] {
  const latest = new Map<string, Transaction>();
  for (const tx of transactions) {
    if (!tx.fixedExpenseId) continue;
    const cur = latest.get(tx.fixedExpenseId);
    if (!cur || tx.date > cur.date) latest.set(tx.fixedExpenseId, tx);
  }

  const result: FixedPriceIncrease[] = [];
  for (const fe of fixedExpenses) {
    const tx = latest.get(fe.id);
    if (!fe.active || !tx) continue;
    const previousCents = toCents(fe.amount);
    const currentCents = toCents(tx.amount);
    const diff = currentCents - previousCents;
    if (diff > 200 && diff * 100 > previousCents * 5) {
      result.push({ fixedExpenseId: fe.id, title: fe.title, previousCents, currentCents, date: tx.date.slice(0, 10) });
    }
  }
  return result;
}
