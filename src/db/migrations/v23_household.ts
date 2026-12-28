import { SQLiteDatabase } from 'expo-sqlite';
import { addColumnIfNotExists, createHouseFundingTrigger, HOUSE_BUDGETS_TABLE_SQL } from '../schema';

/**
 * v23: casal com uma renda só e orçamento da casa.
 * - `transactions.house_funding`: de onde saiu o dinheiro de um gasto da casa
 *   ('house' | 'received'). NULL = gasto dividido (acerto) ou só meu, como antes;
 * - `house_budgets`: tetos combinados, iguais nos dois aparelhos;
 * - trigger que carimba `updated_at` quando só a origem do dinheiro muda.
 * Só acrescenta: nenhum lançamento existente muda. Idempotente.
 */
export const version = 23;

export async function up(db: SQLiteDatabase): Promise<void> {
  await addColumnIfNotExists(db, 'transactions', 'house_funding', 'TEXT');
  await db.execAsync(HOUSE_BUDGETS_TABLE_SQL);
  await createHouseFundingTrigger(db);
}
