import type { Category, CreditCard, PaymentMethod, Transaction, TransactionClassification } from '../../types';
import type { HouseFunding } from '../household';
import { isCreditMethodName } from '../../utils/billing';
import { fromCents } from '../../utils/currencyMath';

/** O que está na folha de edição, ainda sem gravar. */
export interface EditDraft {
  title: string;
  cents: number;
  dateTime: string;
  classification: TransactionClassification;
  category: Category | null;
  subcategory?: string;
  paymentMethodId?: string;
  /** Forma escolhida, se ainda existir */
  paymentMethod: PaymentMethod | null;
  accountId?: string;
  destinationId?: string;
  card?: CreditCard;
  hasActiveCard: boolean;
  isShared: boolean;
  /** Casal com uma renda só: de onde saiu o dinheiro. Ausente = gasto dividido (ou só meu) */
  houseFunding?: HouseFunding;
  /** Viagem ou evento a que o gasto pertence */
  eventId?: string;
  tags: string[];
  receiptUri?: string;
}

const isMovement = (c: TransactionClassification) => c === 'transferencia_interna' || c === 'ajuste_saldo';

/**
 * A despesa vai para a fatura? Vale o nome da forma de pagamento. Se a pessoa não mexeu nela,
 * uma compra que já está no cartão continua lá, mesmo com a forma ou o cartão fora de uso.
 */
export function isCreditDraft(original: Transaction, draft: EditDraft): boolean {
  if (isMovement(original.classification) || draft.classification === 'receita') return false;
  if (original.creditCardId && draft.paymentMethodId === original.paymentMethodId) return true;
  return isCreditMethodName(draft.paymentMethod?.name) && draft.hasActiveCard;
}

/** Lançamento pronto para gravar. O que a pessoa não mudou sai igual ao que entrou. */
export function buildEditedTransaction(original: Transaction, draft: EditDraft): Transaction {
  const amount = fromCents(draft.cents);
  const common = { ...original, date: draft.dateTime, tags: draft.tags, receiptUri: draft.receiptUri };

  if (isMovement(original.classification)) {
    const isAdjustment = original.classification === 'ajuste_saldo';
    return {
      ...common,
      title: draft.title.trim() || original.title,
      // Ajuste guarda o valor com sinal: edita-se o módulo e o sinal é mantido
      amount: isAdjustment && original.amount < 0 ? -amount : amount,
      accountId: draft.accountId,
      destinationAccountId: isAdjustment ? original.destinationAccountId : draft.destinationId,
    };
  }

  const isCredit = isCreditDraft(original, draft);
  const isShared = draft.classification !== 'receita' && draft.isShared;
  const { category } = draft;
  return {
    ...common,
    title: draft.title.trim() || category?.name || original.title,
    amount,
    classification: draft.classification,
    ...(category
      ? {
          categoryId: category.id,
          categoryName: category.name,
          categoryIcon: category.icon,
          categoryColor: category.color,
        }
      : null),
    subcategory: draft.subcategory,
    paymentMethodId: draft.paymentMethodId,
    // Forma excluída depois: o lançamento continua com o nome dela
    paymentMethodName:
      draft.paymentMethod?.name ??
      (draft.paymentMethodId === original.paymentMethodId ? original.paymentMethodName : undefined),
    creditCardId: isCredit ? draft.card?.id ?? original.creditCardId : undefined,
    accountId: isCredit ? undefined : draft.accountId || undefined,
    isShared,
    paidBy: isShared ? original.paidBy || 'me' : undefined,
    houseFunding: isShared ? draft.houseFunding : undefined,
    eventId: draft.classification === 'receita' ? undefined : draft.eventId,
  };
}
