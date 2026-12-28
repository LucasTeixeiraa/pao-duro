/**
 * Como a casa funciona quando dois aparelhos estão pareados:
 * - split: cada pessoa com a sua renda, com divisão e acerto;
 * - single_income: uma renda só paga a casa, sem dívida nem acerto.
 * Sem pareamento o app é "Só eu" e nada disto aparece.
 */
export type HouseholdMode = 'split' | 'single_income';

/** Quem tem a renda no modo single_income, do ponto de vista deste aparelho. */
export type HouseholdEarner = 'me' | 'partner';

/**
 * De onde saiu o dinheiro de um gasto da casa (modo single_income):
 * - house: da conta da casa, que fica no aparelho de quem tem a renda;
 * - received: do dinheiro que a pessoa sem renda já tinha recebido. Não desconta de novo.
 */
export type HouseFunding = 'house' | 'received';

export interface Household {
  mode: HouseholdMode;
  earner: HouseholdEarner;
  /** Conta (deste aparelho) que paga os gastos da casa lançados pela outra pessoa */
  accountId: string | null;
  /** Última mudança do modo (ms); 0 = nunca escolhido */
  updatedAt: number;
}

export const DEFAULT_HOUSEHOLD: Household = { mode: 'split', earner: 'me', accountId: null, updatedAt: 0 };

export const isHouseFunding = (value: unknown): value is HouseFunding => value === 'house' || value === 'received';
