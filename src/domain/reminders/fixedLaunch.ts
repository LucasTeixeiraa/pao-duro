/**
 * Lançar uma ocorrência de conta fixa já cadastrada (pelo aviso, pelo Início ou
 * pelo Calendário), sem redigitar nada.
 */
import { resolveAccount } from '../funding/resolveAccount';
import { Account, Category, CreditCard, FixedExpense, PaymentMethod, Transaction } from '../../types';
import { isCreditMethodName } from '../../utils/billing';
import { fromCents } from '../../utils/currencyMath';
import { isDueDateLaunched } from '../../utils/recurrence';

/**
 * Data do lançamento: hoje, se hoje ainda conta como esta ocorrência; senão, o
 * próprio vencimento. Assim o lançamento nunca "paga" a ocorrência errada.
 */
export function fixedLaunchDate(fe: FixedExpense, dueDate: string, today: string): string {
  return isDueDateLaunched(fe, dueDate, [today]) ? today : dueDate;
}

export interface FixedOccurrenceInput {
  fixedExpense: FixedExpense;
  /** Categoria atual (ícone e cor podem ter mudado desde o cadastro da fixa) */
  category?: Category;
  paymentMethod?: PaymentMethod;
  accounts: Account[];
  cards: CreditCard[];
  amountCents: number;
  date: string; // 'YYYY-MM-DDTHH:mm'
}

/** Origem do dinheiro, na mesma ordem do Lançar: cartão (crédito) ou conta. */
export function resolveFixedFunding({
  fixedExpense,
  category,
  paymentMethod,
  accounts,
  cards,
}: Pick<FixedOccurrenceInput, 'fixedExpense' | 'category' | 'paymentMethod' | 'accounts' | 'cards'>): {
  creditCardId?: string;
  accountId?: string;
} {
  const methodName = paymentMethod?.name ?? fixedExpense.paymentMethodName;
  if (isCreditMethodName(methodName)) {
    const active = cards.filter((c) => c.isActive);
    const lower = (methodName ?? '').toLowerCase();
    const card =
      active.find((c) => lower.includes(c.name.toLowerCase()) || c.name.toLowerCase().includes(lower)) ??
      active[0];
    if (card) return { creditCardId: card.id };
  }
  const { accountId } = resolveAccount({
    accounts,
    paymentChosen: false,
    paymentAccountId: paymentMethod?.accountId,
    categoryAccountId: category?.accountId,
  });
  return { accountId: accountId ?? undefined };
}

export function buildFixedOccurrence(input: FixedOccurrenceInput): Omit<Transaction, 'id' | 'createdAt'> {
  const { fixedExpense: fe, category, paymentMethod, amountCents, date } = input;
  return {
    title: fe.title,
    amount: fromCents(amountCents),
    date,
    classification: 'despesa_fixa',
    categoryId: category?.id ?? fe.categoryId,
    categoryName: category?.name ?? fe.categoryName,
    categoryIcon: category?.icon ?? fe.categoryIcon,
    categoryColor: category?.color ?? fe.categoryColor,
    subcategory: fe.subcategory,
    paymentMethodId: paymentMethod?.id ?? fe.paymentMethodId,
    paymentMethodName: paymentMethod?.name ?? fe.paymentMethodName,
    isFixed: true,
    fixedExpenseId: fe.id,
    ...resolveFixedFunding(input),
  };
}
