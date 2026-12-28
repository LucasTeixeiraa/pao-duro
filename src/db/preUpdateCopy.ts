import type { SQLiteDatabase } from 'expo-sqlite';
import { BackupPayloadData, exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from './backupRestore';
import { bootstrapDatabase } from './bootstrap';
import { migrations } from './migrations';
import { AppSettingsRepository, SETTING_KEYS } from './repositories/AppSettingsRepository';

/**
 * Cópia do banco feita antes de uma atualização mudar o schema.
 * Fica só no aparelho, ao lado do banco. Esta parte é pura (testável com node:sqlite);
 * abrir, copiar e apagar arquivos fica em `database.ts`.
 */
export interface DatabaseCopy {
  /** Nome do arquivo, na pasta de bancos do app */
  name: string;
  /** Versão do banco no momento da cópia */
  fromVersion: number;
  createdAt: number;
}

/** Quantas cópias ficam guardadas; as mais antigas são apagadas. */
export const KEEP_COPIES = 2;

/** Versão atual do banco se houver migração a aplicar; null se é novo ou já está em dia. */
export async function pendingUpdateFrom(db: SQLiteDatabase): Promise<number | null> {
  const table = await db.getFirstAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'migrations'"
  );
  if (!table) return null;
  const row = await db.getFirstAsync<{ v: number | null }>('SELECT MAX(version) AS v FROM migrations');
  const current = row?.v ?? 0;
  const latest = Math.max(...migrations.map((m) => m.version));
  return current > 0 && current < latest ? current : null;
}

const isCopy = (c: unknown): c is DatabaseCopy =>
  typeof c === 'object' &&
  c !== null &&
  typeof (c as DatabaseCopy).name === 'string' &&
  typeof (c as DatabaseCopy).fromVersion === 'number' &&
  typeof (c as DatabaseCopy).createdAt === 'number';

/** Cópias guardadas, da mais nova para a mais antiga. */
export async function listCopies(db: SQLiteDatabase): Promise<DatabaseCopy[]> {
  const raw = await AppSettingsRepository.get(db, SETTING_KEYS.preUpdateCopies);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isCopy).sort((a, b) => b.createdAt - a.createdAt) : [];
  } catch {
    return [];
  }
}

/** Anota uma cópia nova e devolve os nomes dos arquivos que já podem ser apagados. */
export async function registerCopy(db: SQLiteDatabase, copy: DatabaseCopy): Promise<string[]> {
  const all = [copy, ...(await listCopies(db)).filter((c) => c.name !== copy.name)].sort(
    (a, b) => b.createdAt - a.createdAt
  );
  await AppSettingsRepository.set(db, SETTING_KEYS.preUpdateCopies, JSON.stringify(all.slice(0, KEEP_COPIES)));
  return all.slice(KEEP_COPIES).map((c) => c.name);
}

/**
 * Volta os dados de uma cópia para o banco em uso. A cópia pode ser de uma versão
 * antiga: ela é atualizada (`bootstrapDatabase`) e entra pelo mesmo caminho de um
 * arquivo de backup, então passe sempre uma cópia descartável, nunca o original.
 */
export async function restoreFromCopy(main: SQLiteDatabase, disposableCopy: SQLiteDatabase): Promise<void> {
  await bootstrapDatabase(disposableCopy);
  // Mesmo aparelho: as fotos dos comprovantes continuam na pasta do app, então o vínculo volta
  const json = await exportDatabaseToBackupJSON(disposableCopy, { includeReceiptUris: true });
  const data = JSON.parse(json) as BackupPayloadData;
  await main.withTransactionAsync(() => replaceDatabaseDataFromBackup(main, data));
}
