import { SQLiteDatabase } from 'expo-sqlite';
import { addColumnIfNotExists } from '../schema';

/**
 * v22: forma de pagamento do aviso do banco, sugerida ao entrar na fila e
 * trocável antes de lançar. A fila é só do aparelho (fora do backup e do sync).
 * Idempotente: o schema base já cria a coluna.
 */
export const version = 22;

export async function up(db: SQLiteDatabase): Promise<void> {
  await addColumnIfNotExists(
    db,
    'notification_inbox',
    'payment_method_id',
    'TEXT REFERENCES payment_methods(id) ON DELETE SET NULL'
  );
}
