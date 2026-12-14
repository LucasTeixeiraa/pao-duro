/**
 * Simulador do expo-sqlite sobre o `node:sqlite` (Node 22.5+), só para testes.
 * Implementa o subconjunto da API usado pelos repositórios: execAsync, runAsync,
 * getAllAsync, getFirstAsync, withTransactionAsync e prepareAsync.
 */
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { bootstrapDatabase } from '../../bootstrap';

type SqlValue = null | number | bigint | string | Uint8Array;

const toSql = (v: unknown): SqlValue => {
  if (v === undefined || v === null) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number' || typeof v === 'bigint' || typeof v === 'string') return v;
  if (v instanceof Uint8Array) return v;
  return String(v);
};

// expo-sqlite aceita parâmetros variádicos ou um único array
const bind = (args: unknown[]): SqlValue[] => {
  const list = args.length === 1 && Array.isArray(args[0]) ? (args[0] as unknown[]) : args;
  return list.map(toSql);
};

const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;

export interface TestDatabase extends SQLiteDatabase {
  /** Acesso direto ao banco do node:sqlite (asserções). */
  raw: DatabaseSync;
}

export function createTestDatabase(): TestDatabase {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  let inTransaction = false;

  const run = (sql: string, args: unknown[]) => {
    const r = raw.prepare(sql).run(...bind(args));
    return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
  };

  const db = {
    raw,
    async execAsync(sql: string) {
      raw.exec(sql);
    },
    async runAsync(sql: string, ...args: unknown[]) {
      return run(sql, args);
    },
    async getAllAsync<T>(sql: string, ...args: unknown[]): Promise<T[]> {
      return raw.prepare(sql).all(...bind(args)).map((r) => plain<T>(r));
    },
    async getFirstAsync<T>(sql: string, ...args: unknown[]): Promise<T | null> {
      const row = raw.prepare(sql).get(...bind(args));
      return row ? plain<T>(row) : null;
    },
    async withTransactionAsync(task: () => Promise<void>) {
      // Igual ao app: withTransactionAsync não pode ser aninhado
      if (inTransaction) throw new Error('withTransactionAsync aninhado');
      inTransaction = true;
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      } finally {
        inTransaction = false;
      }
    },
    async prepareAsync(sql: string) {
      const stmt = raw.prepare(sql);
      return {
        async executeAsync(...args: unknown[]) {
          const r = stmt.run(...bind(args));
          return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
        },
        async finalizeAsync() {},
      };
    },
  };
  return db as unknown as TestDatabase;
}

/** Banco novo pelo mesmo caminho do app (`bootstrapDatabase`), só com o seed essencial. */
export async function createBootstrappedDatabase(): Promise<TestDatabase> {
  const db = createTestDatabase();
  await bootstrapDatabase(db);
  return db;
}

/** Categoria de despesa simples para os cenários. */
export async function insertCategory(
  db: SQLiteDatabase,
  id: string,
  name: string,
  subcategories: string[] = [],
  classification = 'despesa_variavel'
): Promise<void> {
  await db.runAsync(
    `INSERT INTO categories (id, name, classification, icon, color, display_order)
     VALUES (?, ?, ?, 'cart', '#10B981', 1)`,
    [id, name, classification]
  );
  for (let i = 0; i < subcategories.length; i++) {
    await db.runAsync(
      'INSERT INTO category_subcategories (category_id, name, display_order) VALUES (?, ?, ?)',
      [id, subcategories[i], i]
    );
  }
}
