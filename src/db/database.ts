import * as SQLite from 'expo-sqlite';
import initialUserBackup from '../data/initialUserBackup.json';
import type { BackupPayloadData } from './backupRestore';
import { bootstrapDatabase } from './bootstrap';
import { openAppDatabase } from './openDatabase';
import { DatabaseCopy, listCopies, pendingUpdateFrom, registerCopy, restoreFromCopy } from './preUpdateCopy';

export const DATABASE_NAME = 'budgetcontrol.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/** Copia um banco inteiro para outro arquivo (API de backup do próprio SQLite: inclui o que está no WAL). */
async function copyDatabase(source: SQLite.SQLiteDatabase, destName: string): Promise<void> {
  const dest = await SQLite.openDatabaseAsync(destName, { useNewConnection: true });
  try {
    await SQLite.backupDatabaseAsync({ sourceDatabase: source, destDatabase: dest });
  } finally {
    await dest.closeAsync();
  }
}

const deleteCopyFile = (name: string) =>
  SQLite.deleteDatabaseAsync(name).catch((error: unknown) => {
    console.warn('[banco] cópia antiga não apagada:', error);
  });

/**
 * Se a atualização do app vai mudar o banco, guarda antes uma cópia dele no aparelho.
 * Uma falha aqui (ex.: sem espaço) não impede o app de abrir: as migrações rodam em
 * transação e só acrescentam.
 */
async function copyBeforeUpdate(db: SQLite.SQLiteDatabase): Promise<DatabaseCopy | null> {
  try {
    const fromVersion = await pendingUpdateFrom(db);
    if (fromVersion === null) return null;
    const createdAt = Date.now();
    const copy = { name: `antes-da-atualizacao-v${fromVersion}-${createdAt}.db`, fromVersion, createdAt };
    await copyDatabase(db, copy.name);
    return copy;
  } catch (error) {
    console.warn('[banco] cópia antes da atualização falhou:', error);
    return null;
  }
}

/** Cópias guardadas neste aparelho, da mais nova para a mais antiga. */
export { listCopies as listPreUpdateCopies };

/** Troca os dados atuais pelos de uma cópia guardada. A cópia original não é alterada. */
export async function restorePreUpdateCopy(db: SQLite.SQLiteDatabase, copy: DatabaseCopy): Promise<void> {
  const tempName = `restaurando-${Date.now()}.db`;
  const original = await SQLite.openDatabaseAsync(copy.name, { useNewConnection: true });
  try {
    await copyDatabase(original, tempName);
  } finally {
    await original.closeAsync();
  }
  const temp = await SQLite.openDatabaseAsync(tempName, { useNewConnection: true });
  try {
    await restoreFromCopy(db, temp);
  } finally {
    await temp.closeAsync();
    await deleteCopyFile(tempName);
  }
}

/**
 * Bootstrap do banco de dados:
 * 1. Abre a conexão e configura WAL / chaves estrangeiras
 * 2. Se há migração a aplicar, guarda uma cópia do banco
 * 3. Repara/atualiza o schema e roda as migrações (`bootstrapDatabase`)
 */
export const initDatabase = async (): Promise<SQLite.SQLiteDatabase> => {
  if (dbInstance) {
    return dbInstance;
  }

  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = (async () => {
    const db = await openAppDatabase(DATABASE_NAME);
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA synchronous = NORMAL;
      PRAGMA temp_store = MEMORY;
      PRAGMA cache_size = -4000;
      PRAGMA mmap_size = 30000000;
    `);
    const copy = await copyBeforeUpdate(db);
    await bootstrapDatabase(db, initialUserBackup as unknown as BackupPayloadData);
    if (copy) {
      for (const name of await registerCopy(db, copy)) await deleteCopyFile(name);
    }

    dbInstance = db;
    return db;
  })();

  try {
    return await dbPromise;
  } catch (error) {
    dbPromise = null;
    dbInstance = null;
    throw error;
  }
};

export const getDatabase = async (): Promise<SQLite.SQLiteDatabase> => {
  if (dbInstance) {
    return dbInstance;
  }
  return initDatabase();
};

export const closeDatabase = async (): Promise<void> => {
  if (dbInstance) {
    await dbInstance.closeAsync();
    dbInstance = null;
    dbPromise = null;
  }
};
