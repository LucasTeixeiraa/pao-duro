import { SQLiteDatabase } from 'expo-sqlite';
import { ensureInvoiceCategory, INVOICE_CATEGORY_ID } from './schema';

/**
 * Pagamento de fatura ↔ lançamento no Extrato.
 *
 * Todo pagamento (`invoice_payments`) tem um lançamento `pagamento_fatura` com id
 * `tx-inv-<id do pagamento>`. Ele só aparece no Extrato e carrega a conta debitada:
 * não é receita nem despesa (as compras já contaram como gasto). Excluir o
 * lançamento desfaz o pagamento: o valor volta para a conta e a fatura reabre.
 */
export const INVOICE_PAYMENT_TX_PREFIX = 'tx-inv-';

const INVOICE_CATEGORY = {
  name: 'Fatura do Cartão',
  icon: 'credit-card',
  color: '#94A3B8',
};

export const invoicePaymentTxId = (paymentId: string): string =>
  `${INVOICE_PAYMENT_TX_PREFIX}${paymentId}`;

const paymentIdFromTxId = (txId: string): string | null =>
  txId.startsWith(INVOICE_PAYMENT_TX_PREFIX) ? txId.slice(INVOICE_PAYMENT_TX_PREFIX.length) : null;

/**
 * "2026-11-05" → "2026-11-05T14:32": dia do pagamento com o horário real em que
 * foi registrado (`createdAt`). O Extrato ordena por data e hora.
 */
const toTxDate = (date: string, createdAt: number): string => {
  if (date.includes('T')) return date;
  const at = new Date(createdAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
};

/**
 * Grava o lançamento do pagamento SEM mexer em saldo: quem chama já debitou a conta.
 * Use dentro de `withTransactionAsync`.
 */
export async function insertInvoicePaymentTransaction(
  db: SQLiteDatabase,
  payment: {
    id: string;
    creditCardId: string;
    amount: number;
    date: string;
    createdAt: number;
    accountId?: string | null;
  }
): Promise<void> {
  await ensureInvoiceCategory(db);
  const card = await db.getFirstAsync<{ name: string }>(
    'SELECT name FROM credit_cards WHERE id = ?',
    [payment.creditCardId]
  );
  // credit_card_id fica NULL de propósito: o lançamento não é compra e não entra na fatura
  await db.runAsync(
    `INSERT OR IGNORE INTO transactions (
       id, title, description, amount, date, classification, category_id,
       category_name, category_icon, category_color, is_fixed, created_at,
       account_id, is_shared, paid_by
     ) VALUES (?, ?, NULL, ?, ?, 'pagamento_fatura', ?, ?, ?, ?, 0, ?, ?, 0, 'me')`,
    [
      invoicePaymentTxId(payment.id),
      `Fatura ${card?.name ?? 'do cartão'}`,
      payment.amount,
      toTxDate(payment.date, payment.createdAt),
      INVOICE_CATEGORY_ID,
      INVOICE_CATEGORY.name,
      INVOICE_CATEGORY.icon,
      INVOICE_CATEGORY.color,
      payment.createdAt,
      payment.accountId ?? null,
    ]
  );
}

/** Recalcula valor pago e situação de uma fatura a partir dos pagamentos que restam. */
async function recomputeInvoice(db: SQLiteDatabase, invoiceId: string): Promise<void> {
  const invoice = await db.getFirstAsync<{ total_amount: number }>(
    'SELECT total_amount FROM credit_card_invoices WHERE id = ?',
    [invoiceId]
  );
  if (!invoice) return;
  const sum = await db.getFirstAsync<{ total_paid: number | null }>(
    'SELECT SUM(amount) AS total_paid FROM invoice_payments WHERE invoice_id = ?',
    [invoiceId]
  );
  const paid = Math.round((sum?.total_paid ?? 0) * 100) / 100;
  const status =
    paid <= 0 ? 'open' : invoice.total_amount > 0 && paid >= invoice.total_amount ? 'paid' : 'partial';
  await db.runAsync(
    'UPDATE credit_card_invoices SET paid_amount = ?, status = ? WHERE id = ?',
    [paid, status, invoiceId]
  );
}

/**
 * Desfaz o pagamento ligado ao lançamento `pagamento_fatura`: devolve o valor à
 * conta debitada, apaga o pagamento e reabre a fatura. Não apaga o lançamento
 * (quem chama faz isso). Use dentro de `withTransactionAsync`.
 */
export async function undoInvoicePaymentWithinTransaction(
  db: SQLiteDatabase,
  txRow: { id: string; amount: number; account_id?: string | null }
): Promise<void> {
  if (txRow.account_id && txRow.amount > 0) {
    await db.runAsync('UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?', [
      txRow.amount,
      txRow.account_id,
    ]);
  }
  const paymentId = paymentIdFromTxId(txRow.id);
  if (!paymentId) return;
  const payment = await db.getFirstAsync<{ invoice_id: string }>(
    'SELECT invoice_id FROM invoice_payments WHERE id = ?',
    [paymentId]
  );
  if (!payment) return;
  await db.runAsync('DELETE FROM invoice_payments WHERE id = ?', [paymentId]);
  await recomputeInvoice(db, payment.invoice_id);
}

/**
 * Cria o lançamento dos pagamentos que ainda não têm um (pagamentos de antes da v11
 * ou vindos de backup antigo). Não mexe em saldo: o débito já foi feito na época.
 * A conta debitada não era guardada; usa a conta vinculada ao cartão. Idempotente.
 */
export async function backfillInvoicePaymentTransactions(db: SQLiteDatabase): Promise<void> {
  const missing = await db.getAllAsync<{
    id: string;
    credit_card_id: string;
    amount: number;
    date: string;
    created_at: number;
    account_id: string | null;
  }>(
    `SELECT p.id, p.credit_card_id, p.amount, p.date, p.created_at, c.account_id
     FROM invoice_payments p
     LEFT JOIN credit_cards c ON c.id = p.credit_card_id
     WHERE NOT EXISTS (SELECT 1 FROM transactions t WHERE t.id = ? || p.id)`,
    [INVOICE_PAYMENT_TX_PREFIX]
  );
  for (const p of missing) {
    await insertInvoicePaymentTransaction(db, {
      id: p.id,
      creditCardId: p.credit_card_id,
      amount: p.amount,
      date: p.date,
      createdAt: p.created_at,
      accountId: p.account_id,
    });
  }
}

/** Apaga os lançamentos dos pagamentos de um cartão (ao excluir o cartão). */
export async function deleteInvoicePaymentTransactionsOfCard(
  db: SQLiteDatabase,
  cardId: string
): Promise<void> {
  await db.runAsync(
    `DELETE FROM transactions
     WHERE id IN (SELECT ? || id FROM invoice_payments WHERE credit_card_id = ?)`,
    [INVOICE_PAYMENT_TX_PREFIX, cardId]
  );
}
