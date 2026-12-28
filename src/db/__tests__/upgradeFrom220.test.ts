/**
 * Atualização da v2.2.0 (banco v21) para a versão atual, sem perder nada.
 *
 * A fixture `banco-v2.2.0.json` foi gerada pelo código da própria v2.2.0 (commit 738d151),
 * com dados fictícios em todas as tabelas: contas, categorias e formas criadas pelo usuário,
 * fixas, cartão com fatura paga, parcelas, caixinhas, casal, fechamentos e fila de avisos.
 */
import { BackupPayloadData, exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from '../backupRestore';
import { bootstrapDatabase } from '../bootstrap';
import { migrations } from '../migrations';
import { restoreFromCopy } from '../preUpdateCopy';
import fixture from './fixtures/banco-v2.2.0.json';
import { createBootstrappedDatabase, createTestDatabase, TestDatabase } from './support/sqliteSimulator';

type Row = Record<string, string | number | null>;
const TABLES = fixture.tables as unknown as Record<string, Row[]>;
/** Retirada na v3.0.0: a tabela antiga fica no banco, sem uso, e não vai mais no backup. */
const RETIRED = ['user_achievements'];

function openV220(): TestDatabase {
  const db = createTestDatabase();
  db.raw.exec('PRAGMA foreign_keys = OFF');
  db.raw.exec('CREATE TABLE migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)');
  for (const sql of fixture.ddl) db.raw.exec(sql);
  for (const [table, rows] of Object.entries(TABLES)) {
    for (const row of rows) {
      const cols = Object.keys(row);
      db.raw
        .prepare(`INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
        .run(...cols.map((c) => row[c]));
    }
  }
  db.raw.exec('PRAGMA foreign_keys = ON');
  return db;
}

/** Linhas da tabela só com as colunas que a v2.2.0 tinha, em ordem estável. */
function rowsAsV220(db: TestDatabase, table: string, omit: string[] = []): string[] {
  const cols = Object.keys(TABLES[table][0]).filter((c) => !omit.includes(c));
  return (db.raw.prepare(`SELECT ${cols.join(', ')} FROM ${table}`).all() as Row[])
    .map((r) => JSON.stringify(cols.map((c) => r[c])))
    .sort();
}
const expected = (table: string, omit: string[] = []) => {
  const cols = Object.keys(TABLES[table][0]).filter((c) => !omit.includes(c));
  return TABLES[table].map((r) => JSON.stringify(cols.map((c) => r[c]))).sort();
};

const BACKUP_TABLES = ['accounts', 'categories', 'payment_methods', 'transactions', 'fixed_expenses', 'savings_goals', 'credit_cards'];
/** O arquivo pode ir para a nuvem, então o caminho da foto do comprovante não vai nele. */
const NOT_IN_FILE = ['receipt_uri'];

const USER_TABLES = Object.keys(TABLES).filter((t) => t !== 'migrations' && t !== 'app_settings' && !RETIRED.includes(t));

describe('v2.2.0 → versão atual', () => {
  let db: TestDatabase;
  beforeEach(async () => {
    db = openV220();
    await bootstrapDatabase(db);
  });

  it.each(USER_TABLES)('%s: nenhuma linha some nem muda', (table) => {
    expect(rowsAsV220(db, table)).toEqual(expected(table));
  });

  it('preferências e pareamento do casal continuam como estavam', () => {
    const now = new Map(
      (db.raw.prepare('SELECT key, value FROM app_settings').all() as Row[]).map((r) => [r.key, r.value])
    );
    for (const { key, value } of TABLES.app_settings) expect([key, now.get(key as string)]).toEqual([key, value]);
  });

  it('chega à última versão sem chave estrangeira quebrada', () => {
    const { v } = db.raw.prepare('SELECT MAX(version) AS v FROM migrations').get() as { v: number };
    expect(v).toBe(Math.max(...migrations.map((m) => m.version)));
    expect(db.raw.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(db.raw.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
  });

  it('abrir de novo não muda nada', async () => {
    await bootstrapDatabase(db);
    for (const table of USER_TABLES) expect([table, rowsAsV220(db, table)]).toEqual([table, expected(table)]);
  });

  it('o backup feito depois de atualizar restaura os mesmos dados', async () => {
    const json = JSON.parse(await exportDatabaseToBackupJSON(db)) as BackupPayloadData;
    const other = await createBootstrappedDatabase();
    await other.withTransactionAsync(() => replaceDatabaseDataFromBackup(other, json));
    for (const table of BACKUP_TABLES) {
      expect([table, rowsAsV220(other, table, NOT_IN_FILE)]).toEqual([table, expected(table, NOT_IN_FILE)]);
    }
  });
});

describe('cópia automática feita antes da atualização', () => {
  it('volta tudo, inclusive o vínculo com as fotos dos comprovantes', async () => {
    const main = await createBootstrappedDatabase();
    await restoreFromCopy(main, openV220());
    for (const table of BACKUP_TABLES) expect([table, rowsAsV220(main, table)]).toEqual([table, expected(table)]);
  });
});

describe('arquivo de backup salvo na v2.2.0', () => {
  it('restaura na versão atual, com as conquistas antigas ignoradas', async () => {
    const db = await createBootstrappedDatabase();
    const backup = fixture.backup as unknown as BackupPayloadData;
    expect((fixture.backup as { userAchievements: unknown[] }).userAchievements.length).toBeGreaterThan(0);
    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, backup));
    // A v2.2.0 ainda não exportava a data da última edição
    const omit = [...NOT_IN_FILE, 'updated_at'];
    for (const table of BACKUP_TABLES) {
      expect([table, rowsAsV220(db, table, omit)]).toEqual([table, expected(table, omit)]);
    }
    expect(db.raw.prepare("SELECT 1 FROM sqlite_master WHERE name = 'user_achievements'").get()).toBeUndefined();
  });
});
