import { CreditCard, InvoicePayment, Transaction } from '../types';
import { isExpenseClassification } from './classification';
import { fromCents, toCents } from './currencyMath';

export interface BillingCycle {
  periodStart: string; // 'YYYY-MM-DD' — dia seguinte ao fechamento anterior
  periodEnd: string; // 'YYYY-MM-DD' — dia do fechamento
  dueDate: string; // 'YYYY-MM-DD' — vencimento
  cycleLabel: string; // "06/10 a 05/11"
}

/** Ciclo da fatura que está aberta na data de referência. */
export function getCardBillingCycle(
  closingDay: number,
  dueDay: number,
  referenceDate: Date = new Date()
): BillingCycle {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const day = referenceDate.getDate();
  const pad = (n: number) => String(n).padStart(2, '0');

  let endYear = year;
  let endMonth = month;
  if (day > closingDay) {
    endMonth += 1;
    if (endMonth > 11) {
      endMonth = 0;
      endYear += 1;
    }
  }

  let startYear = endYear;
  let startMonth = endMonth - 1;
  if (startMonth < 0) {
    startMonth = 11;
    startYear -= 1;
  }

  const daysInStartMonth = new Date(startYear, startMonth + 1, 0).getDate();
  const actualStartDay = Math.min(closingDay + 1, daysInStartMonth);
  const periodStart = `${startYear}-${pad(startMonth + 1)}-${pad(actualStartDay)}`;

  const daysInEndMonth = new Date(endYear, endMonth + 1, 0).getDate();
  const actualClosingDay = Math.min(closingDay, daysInEndMonth);
  const periodEnd = `${endYear}-${pad(endMonth + 1)}-${pad(actualClosingDay)}`;

  let dueYear = endYear;
  let dueMonth = endMonth;
  if (dueDay < closingDay) {
    dueMonth += 1;
    if (dueMonth > 11) {
      dueMonth = 0;
      dueYear += 1;
    }
  }
  const daysInDueMonth = new Date(dueYear, dueMonth + 1, 0).getDate();
  const actualDueDay = Math.min(dueDay, daysInDueMonth);
  const dueDate = `${dueYear}-${pad(dueMonth + 1)}-${pad(actualDueDay)}`;

  return {
    periodStart,
    periodEnd,
    dueDate,
    cycleLabel: `${pad(actualStartDay)}/${pad(startMonth + 1)} a ${pad(actualClosingDay)}/${pad(endMonth + 1)}`,
  };
}

/**
 * A forma de pagamento é cartão de crédito? "Cartão de Débito" não conta:
 * débito sai direto da conta, só o crédito vai para a fatura.
 */
export const isCreditMethodName = (name?: string): boolean => {
  const n = name?.toLowerCase() ?? '';
  if (n.includes('débito') || n.includes('debito')) return false;
  return n.includes('crédito') || n.includes('credito') || n.includes('cartão') || n.includes('cartao');
};

// ─── Faturas de um cartão: fechada × aberta ──────────────────────────────────

export interface InvoiceInfo {
  /** Identificador estável da fatura: `inv-<cartão>-<fechamento>` */
  id: string;
  cycle: BillingCycle;
  total: number;
  paid: number;
  remaining: number;
}

export interface CardInvoiceState {
  /** Fatura do ciclo anterior, já fechada. `null` quando não sobrou nada a pagar. */
  closed: InvoiceInfo | null;
  /** Fatura do ciclo atual, ainda recebendo compras. */
  open: InvoiceInfo;
  /** Parcelas e compras com data depois do fechamento da fatura aberta. */
  futureTotal: number;
  /** Limite comprometido: fechada + aberta (o que falta pagar) + parcelas futuras. */
  limitUsed: number;
  availableLimit: number;
  usedPct: number;
}

const invoiceIdFor = (cardId: string, cycle: BillingCycle) => `inv-${cardId}-${cycle.periodEnd}`;

/**
 * Situação das faturas de um cartão hoje. O pagamento vale para a fatura
 * indicada nele (`invoiceId`), então pagar a fechada não abate a aberta.
 */
export function getCardInvoiceState(
  card: CreditCard,
  transactions: Transaction[],
  payments: InvoicePayment[],
  includeUnassigned = false,
  referenceDate: Date = new Date()
): CardInvoiceState {
  const openCycle = getCardBillingCycle(card.closingDay, card.dueDay, referenceDate);
  const [y, m, d] = openCycle.periodStart.split('-').map(Number);
  // Um dia antes do início do ciclo aberto cai dentro do ciclo anterior
  const closedCycle = getCardBillingCycle(card.closingDay, card.dueDay, new Date(y, m - 1, d - 1));

  const cents = { open: 0, closed: 0, future: 0, openPaid: 0, closedPaid: 0 };
  for (const tx of transactions) {
    if (!isExpenseClassification(tx.classification)) continue;
    const belongs =
      tx.creditCardId === card.id ||
      (includeUnassigned && !tx.creditCardId && isCreditMethodName(tx.paymentMethodName));
    if (!belongs) continue;
    const day = tx.date.slice(0, 10);
    if (day > openCycle.periodEnd) cents.future += toCents(tx.amount);
    else if (day >= openCycle.periodStart) cents.open += toCents(tx.amount);
    else if (day >= closedCycle.periodStart) cents.closed += toCents(tx.amount);
  }

  const openId = invoiceIdFor(card.id, openCycle);
  const closedId = invoiceIdFor(card.id, closedCycle);
  for (const p of payments) {
    if (p.creditCardId !== card.id) continue;
    if (p.invoiceId === openId) cents.openPaid += toCents(p.amount);
    else if (p.invoiceId === closedId) cents.closedPaid += toCents(p.amount);
  }

  const build = (id: string, cycle: BillingCycle, total: number, paid: number): InvoiceInfo => ({
    id,
    cycle,
    total: fromCents(total),
    paid: fromCents(paid),
    remaining: fromCents(Math.max(0, total - paid)),
  });
  const open = build(openId, openCycle, cents.open, cents.openPaid);
  const closedInfo = build(closedId, closedCycle, cents.closed, cents.closedPaid);
  const closed = closedInfo.remaining > 0 ? closedInfo : null;

  const usedCents =
    Math.max(0, cents.open - cents.openPaid) + Math.max(0, cents.closed - cents.closedPaid) + cents.future;
  const limitCents = toCents(card.limit);
  return {
    closed,
    open,
    futureTotal: fromCents(cents.future),
    limitUsed: fromCents(usedCents),
    availableLimit: fromCents(Math.max(0, limitCents - usedCents)),
    usedPct: limitCents > 0 ? Math.min(100, (usedCents / limitCents) * 100) : 0,
  };
}

/**
 * Quanto falta pagar nas faturas (fechada + aberta) dos cartões ativos.
 * Compras no crédito sem cartão definido contam só no primeiro cartão.
 */
export function getOutstandingInvoicesTotal(
  cards: CreditCard[],
  transactions: Transaction[],
  payments: InvoicePayment[],
  referenceDate: Date = new Date()
): number {
  let cents = 0;
  cards.forEach((card, index) => {
    if (!card.isActive) return;
    const state = getCardInvoiceState(card, transactions, payments, index === 0, referenceDate);
    cents += toCents(state.open.remaining) + toCents(state.closed?.remaining ?? 0);
  });
  return fromCents(cents);
}

/** "05/11" a partir de "2026-11-05" */
export const formatDayMonth = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
