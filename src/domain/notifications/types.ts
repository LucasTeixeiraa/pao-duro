/**
 * Captura de notificações (PR #5A): tipos do domínio. Tudo aqui é puro (sem banco
 * nem módulo nativo), para ser coberto por testes no Jest.
 */

/** Notificação como o serviço nativo a entrega (uma linha do buffer JSONL). */
export interface RawNotification {
  packageName: string;
  title: string;
  text: string;
  /** Hora em que o Android postou a notificação (ms desde 1970). */
  postedAt: number;
}

export type Institution =
  | 'nubank'
  | 'itau'
  | 'swile'
  | 'bb'
  | 'caixa'
  | 'btg'
  | 'samsung_wallet'
  | 'google_wallet';

/**
 * Como o dinheiro saiu/entrou: `credito` aponta para um cartão; as demais, para
 * uma conta. O Swile tem dois saldos: `voucher` (refeição + alimentação) e `total`.
 */
export type Modality = 'credito' | 'debito' | 'conta' | 'voucher' | 'total';

/** As 5 intenções (decisão de 2026-12-14). */
export type NotificationIntent =
  | 'compra'
  | 'saida_pix_ted'
  | 'entrada'
  | 'transferencia_propria'
  | 'pagamento_fatura';

/** O que um parser de emissor extrai do texto (a intenção vem de `classifyIntent`). */
export interface ParsedFields {
  amountCents: number;
  /** Estabelecimento ou contraparte; '' quando a notificação não informa. */
  merchant: string;
  modality: Modality | null;
  lastDigits?: string;
}

/** Notificação já interpretada, pronta para a fila. */
export interface ParsedNotification extends ParsedFields {
  institution: Institution;
  intent: NotificationIntent;
  occurredAt: number;
  sourcePackage: string;
  rawHash: string;
  rawText: string;
}

export type DiscardReason = 'pacote_desconhecido' | 'ruido' | 'sem_valor' | 'sem_intencao';

export type ParseResult =
  | { ok: true; item: ParsedNotification }
  | { ok: false; reason: DiscardReason };

export type InboxStatus = 'pending' | 'approved' | 'dismissed' | 'merged';

/** Linha de `notification_inbox` (v18), já mapeada. */
export interface InboxItem {
  id: string;
  rawHash: string;
  sourcePackage: string;
  institution: Institution;
  modality: Modality | null;
  intent: NotificationIntent;
  amountCents: number;
  merchant: string;
  merchantNorm: string;
  lastDigits: string | null;
  occurredAt: number;
  rawText: string;
  status: InboxStatus;
  accountId: string | null;
  creditCardId: string | null;
  /** Sugerida pelo texto do aviso e pela conta (v22). */
  paymentMethodId: string | null;
  categoryId: string | null;
  subcategory: string | null;
  isShared: boolean;
  requiresReview: boolean;
  duplicateOfTxId: string | null;
  mergedIntoId: string | null;
  transactionId: string | null;
  approvalBatchId: string | null;
  createdAt: number;
  updatedAt: number;
}
