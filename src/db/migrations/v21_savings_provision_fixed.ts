import { SQLiteDatabase } from 'expo-sqlite';
import { addColumnIfNotExists } from '../schema';

/**
 * v21: caixinha que provisiona uma despesa anual (IPVA, IPTU, seguro…). O
 * vínculo com a fixa define a parcela do mês; apagar a fixa só desfaz o
 * vínculo e o dinheiro guardado fica. Vai no backup. Idempotente: o schema
 * base já cria a coluna.
 */
export const version = 21;

export async function up(db: SQLiteDatabase): Promise<void> {
  await addColumnIfNotExists(
    db,
    'savings_goals',
    'provision_fixed_id',
    'TEXT REFERENCES fixed_expenses(id) ON DELETE SET NULL'
  );
}
