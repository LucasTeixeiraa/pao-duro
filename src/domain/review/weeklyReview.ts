/**
 * Revisão da semana: o que conferir em dois minutos (dias sem lançar, gastos fora do normal,
 * lançamento repetido) e como a semana ficou perto da média. Puro: quem chama passa a data.
 */
import type { Transaction } from '../../types';
import { isExpenseClassification } from '../../utils/classification';
import { toCents } from '../../utils/currencyMath';
import { addDaysToDateString } from '../../utils/formatters';
import { isPaidWithReceivedMoney } from '../household/funding';

/** Semanas anteriores usadas na média. */
const AVERAGE_WEEKS = 8;
const MIN_AVERAGE_WEEKS = 4;
/** Janela do "normal" de cada subcategoria e mínimo de compras para confiar nele. */
const TYPICAL_DAYS = 180;
const MIN_SAMPLES = 5;
const UNUSUAL_RATIO = 2.5;
const UNUSUAL_MIN_CENTS = 5000;
const MAX_UNUSUAL = 5;
/** De domingo a quarta: depois disso a semana já passou. */
const OFFER_DAYS = 3;

export interface ReviewDay {
  date: string;
  cents: number;
  hasLaunch: boolean;
}

export interface UnusualExpense {
  transaction: Transaction;
  /** `high`: bem acima do normal; `repeated`: parece lançado duas vezes */
  reason: 'high' | 'repeated';
  /** Compra típica da subcategoria (só em `high`) */
  typicalCents: number | null;
}

export interface WeeklyReview {
  start: string;
  end: string;
  totalCents: number;
  /** Média semanal das semanas anteriores; null sem histórico suficiente */
  averageCents: number | null;
  days: ReviewDay[];
  emptyDays: string[];
  unusual: UnusualExpense[];
}

const utcDay = (date: string): number => {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};
/** 0 = domingo */
const weekday = (date: string): number => new Date(utcDay(date) * 86_400_000).getUTCDay();

/** Última semana encerrada (segunda a domingo). No domingo, a que termina hoje. */
export function reviewWeek(today: string): { start: string; end: string } {
  const end = addDaysToDateString(today, -weekday(today));
  return { start: addDaysToDateString(end, -6), end };
}

/** O Início sugere a revisão? `doneEnd` = fim da última semana revisada. */
export function shouldOfferReview(input: {
  today: string;
  doneEnd: string | null;
  transactions: Pick<Transaction, 'date'>[];
}): boolean {
  const { start, end } = reviewWeek(input.today);
  if (input.doneEnd !== null && input.doneEnd >= end) return false;
  if (utcDay(input.today) - utcDay(end) > OFFER_DAYS) return false;
  // Precisa haver uso de antes da semana: no começo não há o que comparar
  return input.transactions.some((tx) => tx.date.slice(0, 10) < start);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

const groupKey = (tx: Transaction) => `${tx.categoryId}|${tx.subcategory ?? ''}`;
const sameName = (a: Transaction, b: Transaction) => a.title.trim().toLowerCase() === b.title.trim().toLowerCase();

export function buildWeeklyReview(transactions: Transaction[], today: string): WeeklyReview {
  const { start, end } = reviewWeek(today);
  const averageFrom = addDaysToDateString(start, -7 * AVERAGE_WEEKS);
  const typicalFrom = addDaysToDateString(start, -TYPICAL_DAYS);

  const byDay = new Map<string, ReviewDay>();
  for (let i = 0; i < 7; i++) {
    const date = addDaysToDateString(start, i);
    byDay.set(date, { date, cents: 0, hasLaunch: false });
  }

  let previousCents = 0;
  let firstExpense: string | null = null;
  const week: Transaction[] = [];
  const history = new Map<string, number[]>();

  for (const tx of transactions) {
    const date = tx.date.slice(0, 10);
    if (date > end) continue;
    const isExpense = isExpenseClassification(tx.classification);
    if (!isExpense && tx.classification !== 'receita') continue;
    const day = byDay.get(date);
    if (day) day.hasLaunch = true;
    if (!isExpense || isPaidWithReceivedMoney(tx)) continue;

    const cents = toCents(tx.amount);
    if (day) {
      day.cents += cents;
      if (tx.classification === 'despesa_variavel') week.push(tx);
      continue;
    }
    if (firstExpense === null || date < firstExpense) firstExpense = date;
    if (date >= averageFrom) previousCents += cents;
    if (date >= typicalFrom && tx.classification === 'despesa_variavel' && !tx.eventId) {
      const list = history.get(groupKey(tx));
      if (list) list.push(cents);
      else history.set(groupKey(tx), [cents]);
    }
  }

  const unusual: UnusualExpense[] = [];
  const ordered = [...week].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  ordered.forEach((tx, index) => {
    const cents = toCents(tx.amount);
    const twin = ordered
      .slice(0, index)
      .find(
        (other) =>
          toCents(other.amount) === cents && sameName(other, tx) && utcDay(tx.date) - utcDay(other.date) <= 1
      );
    if (twin) {
      unusual.push({ transaction: tx, reason: 'repeated', typicalCents: null });
      return;
    }
    // Em viagem ou evento, gastar mais que o normal é o esperado
    if (tx.eventId) return;
    const samples = history.get(groupKey(tx)) ?? [];
    if (cents < UNUSUAL_MIN_CENTS || samples.length < MIN_SAMPLES) return;
    const typicalCents = median(samples);
    if (cents >= typicalCents * UNUSUAL_RATIO) unusual.push({ transaction: tx, reason: 'high', typicalCents });
  });

  const days = [...byDay.values()];
  const weeksOfHistory =
    firstExpense === null ? 0 : Math.min(AVERAGE_WEEKS, Math.ceil((utcDay(start) - utcDay(firstExpense)) / 7));
  return {
    start,
    end,
    totalCents: days.reduce((sum, d) => sum + d.cents, 0),
    averageCents: weeksOfHistory >= MIN_AVERAGE_WEEKS ? Math.round(previousCents / weeksOfHistory) : null,
    days,
    emptyDays: days.filter((d) => !d.hasLaunch).map((d) => d.date),
    unusual: unusual
      .sort((a, b) => toCents(b.transaction.amount) - toCents(a.transaction.amount))
      .slice(0, MAX_UNUSUAL),
  };
}
