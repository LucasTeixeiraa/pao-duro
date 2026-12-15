import { InboxItem } from './types';

/**
 * Em que pé está um item da fila, na mesma ordem de prioridade da aprovação
 * (`NotificationInboxRepository.approve`):
 * - `manual`: transferência própria ou pagamento de fatura; não vira lançamento
 *   comum, o usuário registra na Carteira e tira da fila;
 * - `revisar`: compartilhado com o casal; aprovado sozinho, depois de conferir;
 * - `sem_categoria` / `sem_conta`: falta escolher;
 * - `pronto`: pode ir no lote.
 */
export type InboxItemState = 'manual' | 'revisar' | 'sem_categoria' | 'sem_conta' | 'pronto';

export function inboxItemState(item: InboxItem): InboxItemState {
  if (item.intent === 'transferencia_propria' || item.intent === 'pagamento_fatura') return 'manual';
  if (!item.categoryId) return 'sem_categoria';
  if (item.intent === 'entrada' ? !item.accountId : !item.accountId && !item.creditCardId) return 'sem_conta';
  if (item.requiresReview) return 'revisar';
  return 'pronto';
}

export const INBOX_STATE_LABELS: Record<InboxItemState, string> = {
  manual: 'Registre na Carteira',
  revisar: 'Confira a divisão',
  sem_categoria: 'Escolha a categoria',
  sem_conta: 'Escolha a conta',
  pronto: 'Pronto',
};

/** Ids que podem ir juntos num lote (só os prontos). */
export function readyIds(items: InboxItem[]): string[] {
  return items.filter((i) => inboxItemState(i) === 'pronto').map((i) => i.id);
}
