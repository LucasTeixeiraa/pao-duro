import * as SQLite from 'expo-sqlite';
import initialUserBackup from '../data/initialUserBackup.json';
import type { BackupPayloadData } from './backupRestore';
import { bootstrapDatabase } from './bootstrap';

export const DATABASE_NAME = 'budgetcontrol.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Bootstrap do banco de dados:
 * 1. Abre a conexão e configura WAL / chaves estrangeiras
 * 2. Repara/atualiza o schema e roda as migrações (`bootstrapDatabase`)
 */
export const initDatabase = async (): Promise<SQLite.SQLiteDatabase> => {
  if (dbInstance) {
    return dbInstance;
  }

  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = (async () => {
    const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA synchronous = NORMAL;
      PRAGMA temp_store = MEMORY;
      PRAGMA cache_size = -4000;
      PRAGMA mmap_size = 30000000;
    `);
    await bootstrapDatabase(db, initialUserBackup as unknown as BackupPayloadData);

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
