import { SQLiteDatabase } from 'expo-sqlite';
import { backfillInvoicePaymentTransactions } from '../invoicePaymentLedger';
import { ensureInvoiceCategory } from '../schema';

/**
 * v11 — Pagamento de fatura aparece no Extrato como lançamento `pagamento_fatura`
 * (categoria técnica `cat-fatura`) e pode ser desfeito excluindo o lançamento.
 * Só dados: cria os lançamentos dos pagamentos já feitos, sem mexer em saldos.
 */
export const version = 11;

export async function up(db: SQLiteDatabase): Promise<void> {
  await ensureInvoiceCategory(db);
  await backfillInvoicePaymentTransactions(db);
}
