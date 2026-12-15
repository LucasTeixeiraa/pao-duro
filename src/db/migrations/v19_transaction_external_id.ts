import { SQLiteDatabase } from 'expo-sqlite';
import { addColumnIfNotExists } from '../schema';

/**
 * v19: `transactions.external_id`, o identificador da origem (FITID do OFX,
 * id do comprovante etc.). Usado pelo motor único de casamento
 * (`src/domain/matching`) para nunca importar o mesmo lançamento duas vezes.
 * Vai no backup. Idempotente: o schema base já cria a coluna em bancos novos.
 */
export const version = 19;

export async function up(db: SQLiteDatabase): Promise<void> {
  await addColumnIfNotExists(db, 'transactions', 'external_id', 'TEXT');
  await db.execAsync(
    'CREATE INDEX IF NOT EXISTS idx_tx_external_id ON transactions(external_id) WHERE external_id IS NOT NULL;'
  );
}
