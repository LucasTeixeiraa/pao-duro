import { SQLiteDatabase } from 'expo-sqlite';
import { addColumnIfNotExists } from '../schema';

/**
 * v20: aporte programado nas caixinhas ("pague-se primeiro"): valor fixo por
 * mês, dia (1–31) e conta de origem. O app só lembra e sugere; nunca move
 * dinheiro sozinho. Vai no backup. Idempotente: o schema base já cria as colunas.
 */
export const version = 20;

export async function up(db: SQLiteDatabase): Promise<void> {
  await addColumnIfNotExists(db, 'savings_goals', 'auto_amount', 'REAL');
  await addColumnIfNotExists(db, 'savings_goals', 'auto_day', 'INTEGER');
  await addColumnIfNotExists(
    db,
    'savings_goals',
    'auto_account_id',
    'TEXT REFERENCES accounts(id) ON DELETE SET NULL'
  );
}
