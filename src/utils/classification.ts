import { TransactionClassification } from '../types';

/** Despesa de verdade (fixa ou variável). Transferência e ajuste de saldo não são gasto. */
export function isExpenseClassification(classification: TransactionClassification): boolean {
  return classification === 'despesa_fixa' || classification === 'despesa_variavel';
}

/**
 * Lançamento que só move dinheiro entre contas/caixinhas, corrige saldo ou paga
 * fatura (as compras já contaram como gasto): fora de receitas e despesas.
 */
export function isMovementOnly(classification: TransactionClassification): boolean {
  return (
    classification === 'transferencia_interna' ||
    classification === 'ajuste_saldo' ||
    classification === 'pagamento_fatura'
  );
}

/** Lançamento gerado pelo pagamento de fatura: não se edita; excluir desfaz o pagamento. */
export function isInvoicePayment(classification: TransactionClassification): boolean {
  return classification === 'pagamento_fatura';
}
