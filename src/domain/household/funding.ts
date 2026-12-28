import { Household, HouseFunding } from './types';

type Payer = 'me' | 'partner';

/**
 * Origem do dinheiro de um gasto em comum. `null` = gasto dividido, que entra no acerto.
 * Um gasto que já existia não muda de regra sozinho: o dividido continua no acerto e o
 * da casa continua fora dele, mesmo que o casal troque de modo depois.
 */
export function resolveHouseFunding(input: {
  household: Pick<Household, 'mode' | 'earner'>;
  paidBy: Payer;
  requested?: HouseFunding | null;
  /** Origem gravada, se já era gasto em comum; ausente = acabou de virar gasto da casa */
  previous?: HouseFunding | null;
  /** Já veio com conta ou cartão escolhido */
  hasOwnMoney: boolean;
}): HouseFunding | null {
  const { household, paidBy, requested, previous, hasOwnMoney } = input;
  if (previous === null) return null;
  if (previous !== undefined) return requested ?? previous;
  if (household.mode !== 'single_income') return null;
  // Quem tem a renda sempre paga com o dinheiro da casa
  if (paidBy === household.earner) return 'house';
  return requested ?? (hasOwnMoney ? 'received' : 'house');
}

/**
 * Quanto do gasto conta como meu (%), em cada aparelho. O gasto da casa conta inteiro nos
 * dois; o pago com dinheiro já recebido só conta para quem gastou, porque para quem tem a
 * renda ele já saiu quando foi entregue.
 */
export function houseWeightPct(funding: HouseFunding, paidBy: Payer): number {
  return funding === 'received' && paidBy === 'partner' ? 0 : 100;
}

/**
 * Conta deste aparelho para um gasto da casa que veio (ou foi mudado) pela sincronização.
 * `current` = conta gravada aqui; ausente quando o gasto é novo neste aparelho.
 */
export function resolveSyncedHouseAccount(input: {
  household: Household;
  paidBy: Payer;
  funding: HouseFunding;
  /** A origem do dinheiro ou quem pagou mudou (ou o gasto é novo aqui) */
  changed: boolean;
  current?: string | null;
}): string | null {
  const { household, paidBy, funding, changed, current } = input;
  const iAmEarner = household.earner === 'me';
  if (paidBy === 'partner') {
    if (funding !== 'house' || !iAmEarner) return null;
    return changed ? household.accountId : (current ?? null);
  }
  // Meu gasto que passou a sair da conta da casa: devolve o que tinha saído da minha
  if (changed && funding === 'house' && !iAmEarner) return null;
  return current ?? null;
}

/**
 * Gasto que a outra pessoa pagou com dinheiro que já tinha recebido: para quem tem a renda
 * ele já saiu quando foi entregue, então não soma de novo em "minhas despesas".
 */
export const isPaidWithReceivedMoney = (tx: { houseFunding?: HouseFunding; paidBy?: Payer }): boolean =>
  tx.houseFunding === 'received' && tx.paidBy === 'partner';
