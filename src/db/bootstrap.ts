import type { SQLiteDatabase } from 'expo-sqlite';
import { BackupPayloadData, replaceDatabaseDataFromBackup } from './backupRestore';
import { runMigrations } from './migrations';
import {
  createSchema,
  LAST_LEGACY_VERSION,
  SCHEMA_BASELINE_VERSION,
  ensurePaymentMethods,
  seedEssentials,
} from './schema';

const MIGRATIONS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS migrations (
    version INTEGER PRIMARY KEY,
    applied_at INTEGER NOT NULL
  );
`;

/**
 * Apaga todas as tabelas. Usado só para bancos de versões de teste anteriores
 * à v7, que não são mais suportados e recomeçam do zero.
 */
async function dropAllTables(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = OFF;');
  try {
    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
    );
    for (const { name } of tables) {
      await db.execAsync(`DROP TABLE IF EXISTS "${name.replace(/"/g, '""')}";`);
    }
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON;');
  }
  await db.execAsync(MIGRATIONS_TABLE_SQL);
}

/**
 * Leva um banco (já aberto e configurado) até a versão atual:
 * 1. Sempre: `createSchema` idempotente (tabelas, colunas ausentes, índices, triggers)
 * 2. Banco novo: carrega `initialData` (ou só o essencial)
 *    Banco na v7 antiga: atualiza no lugar, preservando os dados
 * 3. Executa migrações incrementais pendentes (versões > schema base)
 */
export async function bootstrapDatabase(
  db: SQLiteDatabase,
  initialData?: BackupPayloadData
): Promise<void> {
  await db.execAsync(MIGRATIONS_TABLE_SQL);

  const versionRow = await db.getFirstAsync<{ max_version: number | null }>(
    'SELECT MAX(version) AS max_version FROM migrations'
  );
  let currentVersion = versionRow?.max_version ?? 0;

  if (currentVersion > 0 && currentVersion < LAST_LEGACY_VERSION) {
    console.warn(`Banco na versão ${currentVersion} não é mais suportado; recriando do zero.`);
    await dropAllTables(db);
    currentVersion = 0;
  }

  const isNewDatabase = currentVersion === 0;
  await db.withTransactionAsync(async () => {
    // Todo boot: cria o que falta e repara colunas ausentes (PRAGMA table_info) antes
    // de qualquer índice, seed ou migração. A versão gravada não garante as colunas:
    // a v7 do APK v2.0 ficou sem payment_methods.account_id.
    await createSchema(db);
    if (currentVersion >= SCHEMA_BASELINE_VERSION) {
      await ensurePaymentMethods(db);
      return;
    }
    if (isNewDatabase && initialData) {
      // A restauração já termina chamando seedEssentials
      await replaceDatabaseDataFromBackup(db, initialData);
    } else {
      await seedEssentials(db);
    }
    await db.runAsync('INSERT OR REPLACE INTO migrations (version, applied_at) VALUES (?, ?)', [
      SCHEMA_BASELINE_VERSION,
      Date.now(),
    ]);
  });

  await runMigrations(db);
}
