import { SQLiteDatabase } from 'expo-sqlite';

/** v10: metas compartilhadas do casal (A Dois), sincronizadas no arquivo cifrado do casal. */
export const version = 10;

export async function up(db: SQLiteDatabase): Promise<void> {
  // Idempotente: o schema base também cria a tabela em bancos novos
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS couple_goals (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      target_amount REAL NOT NULL CHECK (target_amount > 0),
      target_date TEXT,
      icon TEXT NOT NULL DEFAULT 'heart',
      color TEXT NOT NULL DEFAULT '#8B5CF6',
      my_contributed REAL NOT NULL DEFAULT 0,
      partner_contributed REAL NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      is_deleted INTEGER NOT NULL DEFAULT 0
    );
  `);
}
