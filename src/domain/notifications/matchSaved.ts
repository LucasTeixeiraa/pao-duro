import { directionOfClassification, findMatches, MatchDirection } from '../matching/findMatches';
import { toCents } from '../../utils/currencyMath';
import { getLocalDateISO } from '../../utils/formatters';
import { NotificationIntent } from './types';

const directionOfIntent = (intent: NotificationIntent): MatchDirection => {
  switch (intent) {
    case 'entrada':
      return 'entrada';
    case 'transferencia_propria':
      return 'transferencia';
    case 'pagamento_fatura':
      return 'fatura';
    default:
      return 'saida';
  }
};

/**
 * Lançamento já salvo que parece ser esta mesma notificação (o usuário lançou à
 * mão antes): mesmo valor em centavos, mesmo sentido e até 1 dia de diferença.
 * Só marca; quem decide é o usuário na fila. Usa o motor único de casamento.
 */
export function findSavedDuplicate(
  item: { amountCents: number; occurredAt: number; intent: NotificationIntent },
  transactions: { id: string; amount: number; date: string; classification: string }[]
): string | null {
  const [best] = findMatches(
    {
      amountCents: item.amountCents,
      date: getLocalDateISO(new Date(item.occurredAt)),
      direction: directionOfIntent(item.intent),
    },
    transactions.map((tx) => ({
      id: tx.id,
      amountCents: toCents(Math.abs(tx.amount)),
      date: tx.date.slice(0, 10),
      direction: directionOfClassification(tx.classification),
    })),
    { windowDays: 1, ignoreText: true }
  );
  return best?.id ?? null;
}
