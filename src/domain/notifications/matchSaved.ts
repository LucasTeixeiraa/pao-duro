import { TransactionClassification } from '../../types';
import { isExpenseClassification } from '../../utils/classification';
import { toCents } from '../../utils/currencyMath';
import { getLocalDateISO } from '../../utils/formatters';
import { NotificationIntent } from './types';

const DAY_MS = 86_400_000;

/** Dia civil como número inteiro, sem fuso: "2026-12-14" ou "2026-12-14T11:58". */
const dayNumber = (isoDate: string): number => {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};

const sameDirection = (intent: NotificationIntent, classification: string): boolean => {
  switch (intent) {
    case 'entrada':
      return classification === 'receita';
    case 'transferencia_propria':
      return classification === 'transferencia_interna';
    case 'pagamento_fatura':
      return classification === 'pagamento_fatura';
    default:
      return isExpenseClassification(classification as TransactionClassification);
  }
};

/**
 * Lançamento já salvo que parece ser esta mesma notificação (o usuário lançou à
 * mão antes): mesmo valor em centavos, mesmo sentido e até 1 dia de diferença.
 * Só marca; quem decide é o usuário na fila.
 */
export function findSavedDuplicate(
  item: { amountCents: number; occurredAt: number; intent: NotificationIntent },
  transactions: { id: string; amount: number; date: string; classification: string }[]
): string | null {
  const itemDay = dayNumber(getLocalDateISO(new Date(item.occurredAt)));
  let best: string | null = null;
  let bestGap = Infinity;
  for (const tx of transactions) {
    if (toCents(Math.abs(tx.amount)) !== item.amountCents) continue;
    if (!sameDirection(item.intent, tx.classification)) continue;
    const gap = Math.abs(dayNumber(tx.date) - itemDay);
    if (gap <= 1 && gap < bestGap) {
      best = tx.id;
      bestGap = gap;
    }
  }
  return best;
}
