import { Transaction, TransactionClassification } from '../types';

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

/**
 * "Repetir hoje" (gesto de deslizar) só vale para despesa ou receita comum. Ajuste,
 * transferência e pagamento de fatura dobrariam saldo ou fatura; acerto do casal,
 * lançamento de fechamento e parcela pertencem a um fluxo próprio.
 */
export function canRepeatToday(
  tx: Pick<Transaction, 'classification' | 'settlementId' | 'closureId' | 'installmentGroupId'>
): boolean {
  if (tx.classification !== 'receita' && !isExpenseClassification(tx.classification)) return false;
  return !tx.settlementId && !tx.closureId && !tx.installmentGroupId;
}
