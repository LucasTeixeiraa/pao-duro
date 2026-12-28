/** Viagens e eventos: um período com orçamento próprio, separado do mês. Puro. */
import type { Transaction } from '../../types';
import { isExpenseClassification } from '../../utils/classification';
import { toCents } from '../../utils/currencyMath';
import { isPaidWithReceivedMoney } from '../household/funding';

export interface SpendingEvent {
  id: string;
  name: string;
  startDate: string; // 'YYYY-MM-DD'
  endDate: string;
  /** null = só acompanhar quanto custou */
  budget: number | null;
  color: string;
  createdAt: number;
}

export interface EventSummary {
  status: 'upcoming' | 'active' | 'finished';
  spentCents: number;
  count: number;
  remainingCents: number | null;
  /** Dias que faltam, contando hoje */
  daysLeft: number;
  perDayCents: number | null;
  categories: { id: string; name: string; color: string; icon: string; cents: number }[];
}

const utcDay = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

/** Evento em curso no dia. Com dois ao mesmo tempo, vale o que começou por último (o mais específico). */
export function eventForDate(events: SpendingEvent[], date: string): SpendingEvent | null {
  let found: SpendingEvent | null = null;
  for (const e of events) {
    if (date < e.startDate || date > e.endDate) continue;
    if (!found || e.startDate > found.startDate) found = e;
  }
  return found;
}

/** Gastos variáveis das datas do evento que ainda não pertencem a nenhum (o SQL de `linkByDates` usa a mesma regra). */
export function linkableTransactions(
  event: Pick<SpendingEvent, 'startDate' | 'endDate'>,
  transactions: Transaction[]
): Transaction[] {
  return transactions.filter((tx) => {
    const date = tx.date.slice(0, 10);
    return !tx.eventId && tx.classification === 'despesa_variavel' && date >= event.startDate && date <= event.endDate;
  });
}

/** Despesas ligadas ao evento, inclusive as pagas antes dele (passagem, hotel). */
export function eventTransactions(eventId: string, transactions: Transaction[]): Transaction[] {
  return transactions.filter(
    (tx) => tx.eventId === eventId && isExpenseClassification(tx.classification) && !isPaidWithReceivedMoney(tx)
  );
}

export function summarizeEvent(event: SpendingEvent, transactions: Transaction[], today: string): EventSummary {
  const list = eventTransactions(event.id, transactions);
  const categories = new Map<string, EventSummary['categories'][number]>();
  let spentCents = 0;
  for (const tx of list) {
    const cents = toCents(tx.amount);
    spentCents += cents;
    const current = categories.get(tx.categoryId);
    if (current) current.cents += cents;
    else {
      categories.set(tx.categoryId, {
        id: tx.categoryId,
        name: tx.categoryName,
        color: tx.categoryColor,
        icon: tx.categoryIcon,
        cents,
      });
    }
  }
  const status = today < event.startDate ? 'upcoming' : today > event.endDate ? 'finished' : 'active';
  const from = today < event.startDate ? event.startDate : today;
  const daysLeft = status === 'finished' ? 0 : utcDay(event.endDate) - utcDay(from) + 1;
  const remainingCents = event.budget === null ? null : toCents(event.budget) - spentCents;
  return {
    status,
    spentCents,
    count: list.length,
    remainingCents,
    daysLeft,
    perDayCents:
      remainingCents !== null && remainingCents > 0 && daysLeft > 0 ? Math.floor(remainingCents / daysLeft) : null,
    categories: [...categories.values()].sort((a, b) => b.cents - a.cents),
  };
}
