import { SQLiteDatabase } from 'expo-sqlite';
import { ensureTransferCategory, TRANSFER_CATEGORY_ID } from '../schema';

/**
 * v12 — Lote 1 de correções:
 * - Ícone da categoria técnica de transferência era do Ionicons ('swap-horizontal')
 *   e aparecia como "?" no Extrato (MaterialIcons): troca por 'swap-horiz'.
 * - Acertos do casal antigos eram gravados como despesa (Gastos Diversos) ou receita
 *   (Reembolsos) e contavam duas vezes: viram transferência neutra de um lado só.
 *   O saldo das contas não muda (mesma conta, mesmo sentido).
 * - Apaga o token do Drive colado à mão (o login Google passou a ser nativo).
 * - Remove índices de `transactions` já cobertos por índices compostos
 *   (só deixavam a gravação mais lenta). Idempotente.
 */
export const version = 12;

/** Também roda após restaurar backups antigos. */
export async function normalizeTransferIcon(db: SQLiteDatabase): Promise<void> {
  await db.runAsync(
    "UPDATE categories SET icon = 'swap-horiz' WHERE id = ? AND icon = 'swap-horizontal'",
    [TRANSFER_CATEGORY_ID]
  );
  await db.runAsync(
    "UPDATE transactions SET category_icon = 'swap-horiz' WHERE category_icon = 'swap-horizontal'"
  );
}

/** Acertos do casal gravados como receita/despesa viram transferência neutra. */
export async function normalizeLegacyCoupleSettlements(db: SQLiteDatabase): Promise<void> {
  await ensureTransferCategory(db);
  const cat = await db.getFirstAsync<{ name: string; icon: string; color: string }>(
    'SELECT name, icon, color FROM categories WHERE id = ?',
    [TRANSFER_CATEGORY_ID]
  );
  if (!cat) return;
  const settlementIds = `SELECT settlement_transaction_id FROM couple_settlements
                         WHERE settlement_transaction_id IS NOT NULL`;
  // Recebido: a conta vira o destino (o saldo continua creditado)
  await db.runAsync(
    `UPDATE transactions
     SET destination_account_id = account_id, account_id = NULL
     WHERE classification = 'receita' AND id IN (${settlementIds})`
  );
  await db.runAsync(
    `UPDATE transactions
     SET classification = 'transferencia_interna', transfer_type = 'bank_to_bank',
         category_id = ?, category_name = ?, category_icon = ?, category_color = ?,
         credit_card_id = NULL, is_shared = 0
     WHERE classification IN ('receita', 'despesa_variavel', 'despesa_fixa')
       AND id IN (${settlementIds})`,
    [TRANSFER_CATEGORY_ID, cat.name, cat.icon, cat.color]
  );
}

export async function up(db: SQLiteDatabase): Promise<void> {
  await normalizeTransferIcon(db);
  await normalizeLegacyCoupleSettlements(db);
  // Login Google agora é nativo: o token colado à mão não é mais usado nem pode vazar
  await db.runAsync(
    "DELETE FROM app_settings WHERE key IN ('gdrive_access_token', 'gdrive_refresh_token')"
  );
  await db.execAsync(`
    DROP INDEX IF EXISTS idx_tx_date;
    DROP INDEX IF EXISTS idx_tx_month;
    DROP INDEX IF EXISTS idx_tx_category;
    DROP INDEX IF EXISTS idx_tx_credit_card;
  `);
}
