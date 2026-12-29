import { SQLiteDatabase } from 'expo-sqlite';
import { FIXED_EXPENSE_SKIPS_TABLE_SQL } from '../schema';

/**
 * v25: contas fixas ignoradas ("a psicóloga está de férias").
 * `fixed_expense_skips` guarda os vencimentos que a pessoa disse que não vai pagar.
 * Só acrescenta. Fica só neste aparelho: não vai no arquivo do casal. Idempotente.
 */
export const version = 25;

export async function up(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(FIXED_EXPENSE_SKIPS_TABLE_SQL);
}
