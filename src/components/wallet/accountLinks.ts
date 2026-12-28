export interface AccountLinks {
  transactions: number;
  categories: number;
  paymentMethods: number;
  cards: number;
  vaults: number;
}

/** Frase da confirmação com o que perde o vínculo ao excluir a conta. */
export function accountLinksEffect(links: AccountLinks | null): string {
  if (!links) {
    return 'Os lançamentos continuam no extrato, sem conta. Caixinhas, cartões e formas de pagamento ligados a ela ficam sem vínculo.';
  }
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const parts = [
    links.categories > 0 ? plural(links.categories, 'categoria', 'categorias') : null,
    links.paymentMethods > 0 ? plural(links.paymentMethods, 'forma de pagamento', 'formas de pagamento') : null,
    links.cards > 0 ? plural(links.cards, 'cartão', 'cartões') : null,
    links.vaults > 0 ? plural(links.vaults, 'caixinha', 'caixinhas') : null,
  ].filter(Boolean);
  const txText =
    links.transactions > 0
      ? `${plural(links.transactions, 'lançamento continua', 'lançamentos continuam')} no extrato, sem conta.`
      : 'A conta não tem lançamentos.';
  return parts.length > 0 ? `${txText} Também perdem o vínculo: ${parts.join(', ')}.` : txText;
}
