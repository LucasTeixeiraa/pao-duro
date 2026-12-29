import type { CreditCard, FixedExpense, InvoicePayment, Transaction } from '../../types';
import { getCardInvoiceState, isCreditMethodName } from '../../utils/billing';
import { toCents } from '../../utils/currencyMath';
import { getFixedExpenseDueDates, getLaunchedFixedDates, isDueDateResolved } from '../../utils/recurrence';
import { normalizeText } from '../../utils/text';

/**
 * Fluxo de caixa projetado: o saldo disponível dia a dia nas próximas semanas,
 * somando fixas pendentes (fora do crédito), faturas a vencer e receitas que se
 * repetem todo mês. Tudo em centavos; datas civis "AAAA-MM-DD".
 */

export type CashFlowKind = 'fixa' | 'fatura' | 'receita';

export interface CashFlowEvent {
  date: string;
  /** Com sinal: entrada positiva, saída negativa. */
  cents: number;
  title: string;
  kind: CashFlowKind;
}

export interface CashFlowPoint {
  date: string;
  balanceCents: number;
}

export interface CashFlowProjection {
  points: CashFlowPoint[];
  lowest: CashFlowPoint;
  firstNegativeDate: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (iso: string, n: number) => {
  const d = parseIso(iso);
  d.setDate(d.getDate() + n);
  return isoOf(d);
};
const daysInMonth = (y: number, m1: number) => new Date(y, m1, 0).getDate();

/** Meses ("AAAA-MM") que tocam o intervalo [from, to]. */
function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const end = to.slice(0, 7);
  for (;;) {
    const key = `${y}-${pad(m)}`;
    if (key > end) break;
    out.push(key);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

export function projectCashFlow(
  startBalanceCents: number,
  today: string,
  days: number,
  events: CashFlowEvent[]
): CashFlowProjection {
  const byDate = new Map<string, number>();
  for (const e of events) byDate.set(e.date, (byDate.get(e.date) ?? 0) + e.cents);

  const points: CashFlowPoint[] = [];
  let balance = startBalanceCents;
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    balance += byDate.get(date) ?? 0;
    points.push({ date, balanceCents: balance });
  }
  const lowest = points.reduce((min, p) => (p.balanceCents < min.balanceCents ? p : min), points[0]);
  const firstNegativeDate = points.find((p) => p.balanceCents < 0)?.date ?? null;
  return { points, lowest, firstNegativeDate };
}

/**
 * Receitas que entraram nos dois meses anteriores a `from` com o mesmo título viram
 * previsão no mesmo dia dos meses seguintes, com o valor mais recente. Não repete
 * no mês em que ela já entrou.
 */
export function detectRecurringIncomes(transactions: Transaction[], from: string, to: string): CashFlowEvent[] {
  const fromDate = parseIso(from);
  const prev1 = isoOf(new Date(fromDate.getFullYear(), fromDate.getMonth() - 1, 1)).slice(0, 7);
  const prev2 = isoOf(new Date(fromDate.getFullYear(), fromDate.getMonth() - 2, 1)).slice(0, 7);

  const groups = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    if (tx.classification !== 'receita') continue;
    const key = normalizeText(tx.title);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), tx]);
  }

  const events: CashFlowEvent[] = [];
  for (const list of groups.values()) {
    const months = new Set(list.map((t) => t.date.slice(0, 7)));
    const recent = months.has(prev1) ? prev1 : null;
    if (!recent || !(months.has(prev2) || months.has(from.slice(0, 7)))) continue;
    // Cada entrada do mês mais recente vira uma previsão (ex.: salário pago em 3 partes)
    const latestMonth = [...months].sort().at(-1)!;
    const latestEntries = list.filter((t) => t.date.startsWith(latestMonth));
    for (const month of monthsBetween(from, to)) {
      if (months.has(month)) continue;
      const [y, m] = month.split('-').map(Number);
      for (const entry of latestEntries) {
        const day = Number(entry.date.slice(8, 10));
        const date = `${month}-${pad(Math.min(day, daysInMonth(y, m)))}`;
        if (date < from || date > to) continue;
        events.push({ date, cents: toCents(entry.amount), title: entry.title, kind: 'receita' });
      }
    }
  }
  return events.sort((a, b) => a.date.localeCompare(b.date));
}

export interface CashFlowSources {
  today: string;
  to: string;
  fixedExpenses: FixedExpense[];
  transactions: Transaction[];
  creditCards: CreditCard[];
  invoicePayments: InvoicePayment[];
}

/** Saídas previstas: fixas ainda não lançadas nem ignoradas (fora do crédito) e faturas a vencer. */
export function buildCashFlowEvents(src: CashFlowSources): CashFlowEvent[] {
  const events: CashFlowEvent[] = [];
  const launched = getLaunchedFixedDates(src.transactions);

  for (const fe of src.fixedExpenses) {
    // No crédito ela cai na fatura, que já entra abaixo quando lançada
    if (!fe.active || isCreditMethodName(fe.paymentMethodName)) continue;
    for (const date of getFixedExpenseDueDates(fe, src.today, src.to)) {
      if (isDueDateResolved(fe, date, launched.get(fe.id) ?? [])) continue;
      events.push({ date, cents: -toCents(fe.amount), title: fe.title, kind: 'fixa' });
    }
  }

  src.creditCards.forEach((card, index) => {
    if (!card.isActive) return;
    for (const month of monthsBetween(src.today, src.to)) {
      const [y, m] = month.split('-').map(Number);
      const dueDate = `${month}-${pad(Math.min(card.dueDay, daysInMonth(y, m)))}`;
      if (dueDate < src.today || dueDate > src.to) continue;
      // Mesma leitura do Calendário: no dia do vencimento a fatura é a "fechada"
      const state = getCardInvoiceState(card, src.transactions, src.invoicePayments, index === 0, parseIso(dueDate));
      const due = [state.closed, state.open].find((inv) => inv && inv.cycle.dueDate === dueDate);
      if (!due || due.remaining <= 0) continue;
      events.push({ date: dueDate, cents: -toCents(due.remaining), title: `Fatura ${card.name}`, kind: 'fatura' });
    }
  });

  return events.sort((a, b) => a.date.localeCompare(b.date));
}
