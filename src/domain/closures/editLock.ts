import { TransactionClassification } from '../../types';
import { toCents } from '../../utils/currencyMath';

/** Campos de um lançamento que decidem se ele pode mudar depois de um acerto/fechamento. */
export interface LockableTransaction {
  amount: number;
  date: string;
  classification: TransactionClassification;
  accountId?: string | null;
  destinationAccountId?: string | null;
  creditCardId?: string | null;
  paymentMethodId?: string | null;
  isShared?: boolean;
  paidBy?: 'me' | 'partner';
  customMyWeightPct?: number | null;
  /** Acerto do casal: trava valor, data, conta e divisão */
  settlementId?: string | null;
  /** Fechamento do mês: só avisa */
  closureId?: string | null;
}

export type LockedField = 'amount' | 'date' | 'account' | 'split' | 'classification';
export type LockWarning = 'month_closed';

const same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);
const samePct = (a?: number | null, b?: number | null) =>
  a === null || a === undefined || b === null || b === undefined ? same(a, b) : toCents(a) === toCents(b);

const warningOf = (tx: LockableTransaction): LockWarning | null => (tx.closureId ? 'month_closed' : null);

/**
 * Edição de lançamento que está num acerto do casal: só o cosmético muda
 * (descrição, categoria/subcategoria). Para o resto, desfazer o acerto antes.
 */
export function checkTransactionEdit(
  original: LockableTransaction,
  next: LockableTransaction
): { allowed: boolean; lockedFields: LockedField[]; warning: LockWarning | null } {
  const warning = warningOf(original);
  if (!original.settlementId) return { allowed: true, lockedFields: [], warning };

  const locked: LockedField[] = [];
  if (toCents(original.amount) !== toCents(next.amount)) locked.push('amount');
  if (original.date !== next.date) locked.push('date');
  if (
    !same(original.accountId, next.accountId) ||
    !same(original.destinationAccountId, next.destinationAccountId) ||
    !same(original.creditCardId, next.creditCardId) ||
    !same(original.paymentMethodId, next.paymentMethodId)
  ) {
    locked.push('account');
  }
  if (
    Boolean(original.isShared) !== Boolean(next.isShared) ||
    (original.paidBy ?? 'me') !== (next.paidBy ?? 'me') ||
    !samePct(original.customMyWeightPct, next.customMyWeightPct)
  ) {
    locked.push('split');
  }
  if (original.classification !== next.classification) locked.push('classification');

  return { allowed: locked.length === 0, lockedFields: locked, warning };
}

export function checkTransactionDelete(
  tx: LockableTransaction
): { allowed: true; warning: LockWarning | null } | { allowed: false; reason: 'settled'; warning: LockWarning | null } {
  const warning = warningOf(tx);
  if (tx.settlementId) return { allowed: false, reason: 'settled', warning };
  return { allowed: true, warning };
}

/** Mensagem única para a tela e para o erro do repositório. */
export const SETTLED_LOCK_MESSAGE =
  'Este lançamento faz parte de um acerto do casal. Para mudar valor, data, conta ou divisão (ou excluir), desfaça o acerto antes.';
