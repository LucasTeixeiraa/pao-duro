import { SQLiteDatabase } from 'expo-sqlite';
import { addColumnIfNotExists, createCoupleSyncTriggers } from '../schema';

/**
 * v17: sync do casal v4.
 * - `transactions.updated_at` (ms) para o merge "edição mais recente vence";
 * - `sync_tombstones` para a exclusão de um gasto em comum chegar ao outro aparelho;
 * - triggers que mantêm os dois atualizados (também recriados pelo createSchema).
 * Idempotente: o schema base já cria tudo em bancos novos.
 */
export const version = 17;

export async function up(db: SQLiteDatabase): Promise<void> {
  await addColumnIfNotExists(db, 'transactions', 'updated_at', 'INTEGER');
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS sync_tombstones (
      id TEXT PRIMARY KEY,
      deleted_at INTEGER NOT NULL
    );
  `);
  await createCoupleSyncTriggers(db);
}
