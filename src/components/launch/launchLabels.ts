import { TransactionClassification } from '../../types';

/** Rótulo do botão de salvar do Lançar, por tipo. */
export const SAVE_LABEL: Record<TransactionClassification, string> = {
  despesa_variavel: 'Salvar despesa',
  receita: 'Salvar receita',
  despesa_fixa: 'Salvar despesa fixa',
  transferencia_interna: 'Transferir',
  ajuste_saldo: 'Salvar ajuste', // ajustes nascem em Carteira › Ajustar saldo, não aqui
  pagamento_fatura: 'Pagar fatura', // nasce em Carteira › Pagar fatura, não aqui
};

/** Prefixo da dica da conta: de onde ela veio. */
export const ACCOUNT_SOURCE_HINT = {
  manual: 'Escolhida por você · ',
  category: 'Padrão da categoria · ',
  payment: 'Padrão da forma de pagamento · ',
  default: '',
} as const;
