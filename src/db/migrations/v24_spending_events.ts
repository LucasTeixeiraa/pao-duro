import { SQLiteDatabase } from 'expo-sqlite';
import { addColumnIfNotExists, SPENDING_EVENTS_TABLE_SQL } from '../schema';

/**
 * v24: viagens e eventos.
 * - `spending_events`: nome, datas e orçamento (opcional) de cada um;
 * - `transactions.event_id`: a que evento o gasto pertence. NULL = nenhum, como antes.
 * Só acrescenta. Fica só neste aparelho: não vai no arquivo do casal. Idempotente.
 */
export const version = 24;

export async function up(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(SPENDING_EVENTS_TABLE_SQL);
  await addColumnIfNotExists(db, 'transactions', 'event_id', 'TEXT');
}
