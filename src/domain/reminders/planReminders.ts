/**
 * Planejamento dos avisos de vencimento (contas fixas e faturas), em função pura.
 * O agendamento de verdade fica em `services/notifications.ts` (`syncScheduledReminders`).
 */
import { CreditCard, FixedExpense, InvoicePayment, Transaction } from '../../types';
import { getCardInvoiceState } from '../../utils/billing';
import { addDaysToDateString, getLocalDateISO } from '../../utils/formatters';
import { getPendingDueDates } from '../../utils/recurrence';
import type { ContributionReminder } from '../savings/scheduledContribution';

/** Quantos vencimentos futuros de cada fixa ficam agendados de uma vez. */
export const FIXED_REMINDERS_PER_EXPENSE = 2;
/** Até onde procurar vencimentos (cobre a frequência anual com folga). */
const LOOKAHEAD_DAYS = 800;

export const FIXED_REMINDER_TIME = { hour: 9, minute: 15 } as const;
export const INVOICE_REMINDER_TIME = { hour: 9, minute: 0 } as const;

interface ReminderBase {
  /** Identificador estável: o mesmo vencimento gera sempre o mesmo id */
  id: string;
  title: string;
  dueDate: string; // 'YYYY-MM-DD'
  fireDate: string; // 'YYYY-MM-DD'
  hour: number;
  minute: number;
}

export interface FixedReminder extends ReminderBase {
  kind: 'fixed';
  fixedExpenseId: string;
}

export interface InvoiceReminder extends ReminderBase {
  kind: 'invoice';
  cardId: string;
}

export type PlannedReminder = FixedReminder | InvoiceReminder | ContributionReminder;

const fireMoment = (date: string, time: { hour: number; minute: number }): Date => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, time.hour, time.minute);
};

/**
 * Dia do aviso: `daysBefore` antes do vencimento. Se esse momento já passou,
 * avisa no próprio vencimento; se até ele já passou, não há aviso.
 */
function resolveFireDate(
  dueDate: string,
  daysBefore: number,
  time: { hour: number; minute: number },
  now: Date
): string | null {
  const early = addDaysToDateString(dueDate, -Math.max(0, daysBefore));
  if (fireMoment(early, time) > now) return early;
  if (fireMoment(dueDate, time) > now) return dueDate;
  return null;
}

export interface PlanFixedInput {
  fixedExpenses: FixedExpense[];
  /** `getLaunchedFixedDates(transações)` */
  launched: Map<string, string[]>;
  now: Date;
  daysBefore: number;
  perExpense?: number;
}

/** Próximos vencimentos ainda não lançados de cada fixa ativa. */
export function planFixedReminders({
  fixedExpenses,
  launched,
  now,
  daysBefore,
  perExpense = FIXED_REMINDERS_PER_EXPENSE,
}: PlanFixedInput): FixedReminder[] {
  const today = getLocalDateISO(now);
  const until = addDaysToDateString(today, LOOKAHEAD_DAYS);
  const out: FixedReminder[] = [];
  for (const fe of fixedExpenses) {
    if (!fe.active) continue;
    let count = 0;
    for (const dueDate of getPendingDueDates(fe, today, until, launched)) {
      if (count >= perExpense) break;
      const fireDate = resolveFireDate(dueDate, daysBefore, FIXED_REMINDER_TIME, now);
      if (!fireDate) continue;
      out.push({
        kind: 'fixed',
        id: `fixed:${fe.id}:${dueDate}`,
        fixedExpenseId: fe.id,
        title: fe.title,
        dueDate,
        fireDate,
        ...FIXED_REMINDER_TIME,
      });
      count += 1;
    }
  }
  return out;
}

export interface PlanInvoiceInput {
  cards: CreditCard[];
  transactions: Transaction[];
  payments: InvoicePayment[];
  now: Date;
  daysBefore: number;
}

/**
 * Faturas com algo a pagar (fechada ou aberta). A aberta que ainda não tem
 * compras entra no próximo replanejamento, quando a primeira compra aparecer.
 */
export function planInvoiceReminders({
  cards,
  transactions,
  payments,
  now,
  daysBefore,
}: PlanInvoiceInput): InvoiceReminder[] {
  const out: InvoiceReminder[] = [];
  cards
    .filter((c) => c.isActive)
    .forEach((card, index) => {
      // Compras no crédito sem cartão definido contam só no primeiro cartão (como no resto do app)
      const state = getCardInvoiceState(card, transactions, payments, index === 0, now);
      const invoices = [state.closed, state.open.remaining > 0 ? state.open : null];
      for (const info of invoices) {
        if (!info) continue;
        const fireDate = resolveFireDate(info.cycle.dueDate, daysBefore, INVOICE_REMINDER_TIME, now);
        if (!fireDate) continue;
        out.push({
          kind: 'invoice',
          id: `invoice:${info.id}`,
          cardId: card.id,
          title: card.name,
          dueDate: info.cycle.dueDate,
          fireDate,
          ...INVOICE_REMINDER_TIME,
        });
      }
    });
  return out;
}

/**
 * Texto do aviso. Nunca leva valor: a notificação aparece na tela de bloqueio.
 */
export function describeReminder(r: PlannedReminder): { title: string; body: string } {
  const when =
    r.fireDate === r.dueDate
      ? 'Vence hoje'
      : addDaysToDateString(r.fireDate, 1) === r.dueDate
        ? 'Vence amanhã'
        : `Vence em ${r.dueDate.slice(8, 10)}/${r.dueDate.slice(5, 7)}`;
  if (r.kind === 'fixed') {
    return { title: `📅 ${r.title}`, body: `${when}. Toque para lançar.` };
  }
  if (r.kind === 'contribution') {
    return { title: `🐷 Hora de guardar`, body: `Caixinha ${r.title}: toque para guardar o valor do mês.` };
  }
  return { title: `💳 Fatura do ${r.title}`, body: `${when}. Abra o app para ver o valor.` };
}

/** Antecedência salva em Ajustes: 0 ("no dia") a 7 dias; 2 quando não há valor. */
export function parseReminderDaysBefore(raw: string | null | undefined): number {
  const n = parseInt(raw ?? '', 10);
  if (Number.isNaN(n)) return 2;
  return Math.max(0, Math.min(7, n));
}
