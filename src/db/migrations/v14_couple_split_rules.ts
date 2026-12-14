import { SQLiteDatabase } from 'expo-sqlite';

/**
 * v14: regras de divisão do casal (A Dois › Regras de divisão).
 * Cada aparelho tem as suas: entram no backup, mas não no arquivo cifrado do casal.
 */
export const version = 14;

export async function up(db: SQLiteDatabase): Promise<void> {
  // Idempotente: o schema base também cria a tabela em bancos novos
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS couple_split_rules (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      subcategory TEXT NOT NULL DEFAULT '',
      mode TEXT NOT NULL CHECK (mode IN ('proportional', 'fixed')),
      my_pct REAL CHECK (my_pct IS NULL OR (my_pct >= 0 AND my_pct <= 100)),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (category_id, subcategory)
    );
  `);
}
