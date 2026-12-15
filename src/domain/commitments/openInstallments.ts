import type { CreditCard, Transaction } from '../../types';
import { getCardBillingCycle } from '../../utils/billing';
import { toCents } from '../../utils/currencyMath';
import { isExpenseClassification } from '../../utils/classification';

export interface OpenInstallments {
  totalCents: number;
  /** Quanto já está comprometido em cada mês de vencimento ('YYYY-MM'), em ordem. */
  months: { month: string; cents: number }[];
  /** Uma linha por compra parcelada que ainda tem parcela a vencer. */
  groups: { groupId: string; title: string; remaining: number; total: number; remainingCents: number }[];
}

function parseIso(date: string): Date {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Data em que a parcela sai do bolso: vencimento da fatura no crédito, a própria data fora dele. */
function payDate(tx: Transaction, cards: Map<string, CreditCard>): string {
  const card = tx.creditCardId ? cards.get(tx.creditCardId) : undefined;
  if (!card) return tx.date.slice(0, 10);
  return getCardBillingCycle(card.closingDay, card.dueDay, parseIso(tx.date)).dueDate;
}

/** Parcelas que ainda vão vencer depois de hoje. */
export function getOpenInstallments(transactions: Transaction[], creditCards: CreditCard[], today: string): OpenInstallments {
  const cards = new Map(creditCards.map((c) => [c.id, c]));
  const byMonth = new Map<string, number>();
  const groups = new Map<string, OpenInstallments['groups'][number]>();
  let totalCents = 0;

  for (const tx of transactions) {
    if (!tx.installmentGroupId || !isExpenseClassification(tx.classification)) continue;
    const due = payDate(tx, cards);
    if (due <= today) continue;
    const cents = toCents(tx.amount);
    totalCents += cents;
    byMonth.set(due.slice(0, 7), (byMonth.get(due.slice(0, 7)) ?? 0) + cents);
    const g = groups.get(tx.installmentGroupId) ?? {
      groupId: tx.installmentGroupId,
      title: tx.title,
      remaining: 0,
      total: tx.totalInstallments ?? 0,
      remainingCents: 0,
    };
    g.remaining += 1;
    g.remainingCents += cents;
    groups.set(tx.installmentGroupId, g);
  }

  return {
    totalCents,
    months: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, cents]) => ({ month, cents })),
    groups: [...groups.values()].sort((a, b) => b.remainingCents - a.remainingCents),
  };
}
