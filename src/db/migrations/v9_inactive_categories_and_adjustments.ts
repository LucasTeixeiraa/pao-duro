import { SQLiteDatabase } from 'expo-sqlite';
import { addColumnIfNotExists, normalizeLegacyAdjustments } from '../schema';

/**
 * v9 — Categorias podem ser inativadas (em vez de excluídas) e o ajuste de saldo
 * vira um tipo próprio de lançamento ('ajuste_saldo'), fora de receitas e despesas.
 */
export const version = 9;

export async function up(db: SQLiteDatabase): Promise<void> {
  await addColumnIfNotExists(db, 'categories', 'is_active', 'INTEGER NOT NULL DEFAULT 1');
  await normalizeLegacyAdjustments(db);
}
