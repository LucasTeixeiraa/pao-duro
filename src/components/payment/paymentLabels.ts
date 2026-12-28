import { Account, PaymentMethod } from '../../types';
import { isCreditMethodName } from '../../utils/billing';

/** De onde sai (ou onde entra) o dinheiro de uma forma de pagamento, em uma linha. */
export function describePaymentAccount(method: PaymentMethod, accounts: Account[], isIncome = false): string {
  if (!isIncome && isCreditMethodName(method.name)) return 'Entra na fatura do cartão';
  const account = accounts.find((a) => a.id === method.accountId && a.isActive !== false);
  if (!account) return 'Sem conta padrão';
  return isIncome ? `Entra em ${account.name}` : `Sai de ${account.name}`;
}
