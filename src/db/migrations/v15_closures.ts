import { SQLiteDatabase } from 'expo-sqlite';

/**
 * v15: lotes de fechamento (acerto do casal por período e fechamento guiado do mês).
 * - tabela `closures` + `transactions.closure_id` (fechamento do mês; só avisa na edição)
 * - acertos do casal continuam marcando `transactions.settlement_id` (= id do lote)
 * - acertos mensais antigos (couple_settlements 'settled') viram lotes `legacy_month`
 *   com o mesmo id, então os vínculos existentes continuam valendo.
 * Idempotente: o schema base também cria a tabela e a coluna em bancos novos.
 */
export const version = 15;

export const CLOSURES_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS closures (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('couple_settlement', 'month_close')),
    scope_mode TEXT NOT NULL CHECK (scope_mode IN ('open_until', 'custom_range', 'legacy_month')),
    period_start TEXT NOT NULL,
    period_end TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'reverted')),
    item_count INTEGER NOT NULL DEFAULT 0,
    my_paid REAL NOT NULL DEFAULT 0,
    partner_paid REAL NOT NULL DEFAULT 0,
    net_receiver TEXT CHECK (net_receiver IS NULL OR net_receiver IN ('me', 'partner', 'none')),
    net_amount REAL NOT NULL DEFAULT 0,
    transfer_transaction_id TEXT,
    account_id TEXT,
    snapshot_json TEXT,
    created_at INTEGER NOT NULL,
    confirmed_at INTEGER
  );
`;

export const CLOSURES_INDEXES_SQL = `
  CREATE INDEX IF NOT EXISTS idx_closures_kind_status ON closures(kind, status, period_end);
  CREATE INDEX IF NOT EXISTS idx_transactions_shared_open ON transactions(is_shared, settlement_id, date);
  CREATE INDEX IF NOT EXISTS idx_transactions_closure ON transactions(closure_id) WHERE closure_id IS NOT NULL;
`;

/** Sentido do acerto pelo lançamento (alias `acerto`): entrou na minha conta = recebi. */
export const LEGACY_RECEIVER_FROM_TRANSFER_SQL = `CASE
          WHEN COALESCE(acerto.destination_account_id, '') <> '' AND COALESCE(acerto.account_id, '') = ''
            THEN 'me'
          ELSE 'partner'
        END`;

/**
 * Acertos mensais antigos → lotes `legacy_month` (mesmo id). Também roda após
 * restaurar um backup sem lotes. INSERT OR IGNORE: nunca sobrescreve um lote.
 */
export async function backfillLegacyClosures(db: SQLiteDatabase, settlementId?: string): Promise<void> {
  await db.runAsync(
    `
    INSERT OR IGNORE INTO closures (
      id, kind, scope_mode, period_start, period_end, status, item_count,
      my_paid, partner_paid, net_receiver, net_amount, transfer_transaction_id,
      account_id, snapshot_json, created_at, confirmed_at
    )
    SELECT
      s.id, 'couple_settlement', 'legacy_month',
      s.month_key || '-01', date(s.month_key || '-01', '+1 month', '-1 day'), 'confirmed',
      (SELECT COUNT(*) FROM transactions t WHERE t.settlement_id = s.id),
      s.my_paid_total, s.partner_paid_total,
      -- O lançamento do acerto é o dinheiro que de fato mudou de mão: vale mais que a linha
      CASE
        WHEN acerto.id IS NOT NULL THEN ${LEGACY_RECEIVER_FROM_TRANSFER_SQL}
        WHEN s.net_receiver IN ('me', 'partner', 'none') THEN s.net_receiver
        ELSE NULL
      END,
      COALESCE(ABS(acerto.amount), s.net_settlement_amount), s.settlement_transaction_id,
      (SELECT COALESCE(t.account_id, t.destination_account_id) FROM transactions t
        WHERE t.id = s.settlement_transaction_id),
      json_object(
        'version', 1,
        'origin', 'me',
        'itemIds', json((SELECT json_group_array(t.id) FROM transactions t WHERE t.settlement_id = s.id)),
        'weightsByMonth', json_object(s.month_key, s.my_weight_pct)
      ),
      COALESCE(s.settled_at, s.updated_at), COALESCE(s.settled_at, s.updated_at)
    FROM couple_settlements s
    LEFT JOIN transactions acerto ON acerto.id = s.settlement_transaction_id
    WHERE s.status = 'settled' AND (? IS NULL OR s.id = ?)
  `,
    [settlementId ?? null, settlementId ?? null]
  );
}

export async function up(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(CLOSURES_TABLE_SQL);
  const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(transactions)');
  if (!cols.some((c) => c.name === 'closure_id')) {
    await db.execAsync('ALTER TABLE transactions ADD COLUMN closure_id TEXT');
  }
  await db.execAsync(CLOSURES_INDEXES_SQL);
  await backfillLegacyClosures(db);
}
