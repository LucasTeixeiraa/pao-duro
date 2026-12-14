import { SQLiteDatabase } from 'expo-sqlite';
import { LEGACY_RECEIVER_FROM_TRANSFER_SQL } from './v15_closures';

/**
 * v16: repara o líquido dos acertos mensais antigos (lotes `legacy_month`).
 * O `settleMonth` lançava o acerto com o percentual de cada gasto, mas a linha de
 * `couple_settlements` (e o lote copiado dela) guardava o líquido só pelo peso da
 * renda: o histórico mostrava "Você pagou R$ 6,96" para um acerto de R$ 20,44.
 * Fonte da verdade: o lançamento do acerto (valor e sentido). Só lotes feitos neste
 * aparelho, confirmados e com o lançamento ainda existente. Idempotente.
 */
export const version = 16;

export async function repairLegacySettlementNets(db: SQLiteDatabase): Promise<void> {
  await db.runAsync(`
    UPDATE closures
    SET
      net_amount = (SELECT ABS(acerto.amount) FROM transactions acerto
                    WHERE acerto.id = closures.transfer_transaction_id),
      net_receiver = (SELECT ${LEGACY_RECEIVER_FROM_TRANSFER_SQL} FROM transactions acerto
                      WHERE acerto.id = closures.transfer_transaction_id)
    WHERE kind = 'couple_settlement'
      AND scope_mode = 'legacy_month'
      AND status = 'confirmed'
      AND COALESCE(json_extract(snapshot_json, '$.origin'), 'me') = 'me'
      AND transfer_transaction_id IN (SELECT id FROM transactions)
  `);
  await db.runAsync(`
    UPDATE couple_settlements
    SET
      net_settlement_amount = (SELECT c.net_amount FROM closures c WHERE c.id = couple_settlements.id),
      net_receiver = (SELECT c.net_receiver FROM closures c WHERE c.id = couple_settlements.id)
    WHERE status = 'settled'
      AND settlement_transaction_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM closures c
        WHERE c.id = couple_settlements.id
          AND c.scope_mode = 'legacy_month'
          AND c.status = 'confirmed'
          AND c.transfer_transaction_id = couple_settlements.settlement_transaction_id
      )
  `);
}

export async function up(db: SQLiteDatabase): Promise<void> {
  await repairLegacySettlementNets(db);
}
