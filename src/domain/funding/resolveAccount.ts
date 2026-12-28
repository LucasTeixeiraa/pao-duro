/** De onde veio a conta sugerida num lançamento. */
export type AccountSource = 'manual' | 'payment' | 'category' | 'default';

export interface ResolveAccountInput {
  accounts: { id: string; isActive?: boolean }[];
  /** Conta que o usuário trocou à mão neste lançamento */
  manualId?: string | null;
  /** Conta padrão da forma de pagamento (`payment_methods.account_id`) */
  paymentAccountId?: string | null;
  /** O usuário escolheu a forma de pagamento (não é só a pré-selecionada) */
  paymentChosen: boolean;
  /** Conta padrão da categoria (`categories.account_id`) */
  categoryAccountId?: string | null;
}

/**
 * De qual conta o dinheiro sai (ou em qual entra), do mais ao menos específico:
 * 1. a conta trocada à mão;
 * 2. a conta da forma de pagamento que o usuário escolheu (Vale → conta do vale);
 * 3. a conta da categoria;
 * 4. a conta da forma pré-selecionada;
 * 5. a primeira conta ativa.
 * Vínculo com conta inativa ou apagada é ignorado.
 */
export function resolveAccount(input: ResolveAccountInput): { accountId: string | null; source: AccountSource } {
  const { accounts, manualId, paymentAccountId, paymentChosen, categoryAccountId } = input;
  if (manualId && accounts.some((a) => a.id === manualId)) return { accountId: manualId, source: 'manual' };

  const usable = (id?: string | null): id is string =>
    Boolean(id) && accounts.some((a) => a.id === id && a.isActive !== false);
  if (paymentChosen && usable(paymentAccountId)) return { accountId: paymentAccountId, source: 'payment' };
  if (usable(categoryAccountId)) return { accountId: categoryAccountId, source: 'category' };
  if (usable(paymentAccountId)) return { accountId: paymentAccountId, source: 'payment' };
  const first = accounts.find((a) => a.isActive !== false) ?? accounts[0];
  return { accountId: first?.id ?? null, source: 'default' };
}
