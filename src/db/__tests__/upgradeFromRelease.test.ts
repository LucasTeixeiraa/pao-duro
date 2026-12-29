/**
 * Atualização de cada versão já publicada para a atual, sem perder nada.
 *
 * Cada fixture `banco-vX.Y.Z.json` foi gerada pelo código da própria versão, com dados fictícios
 * em todas as tabelas: contas, categorias e formas criadas pelo usuário, fixas, cartão com fatura
 * paga, parcelas, caixinhas, casal, fechamentos, fila de avisos e, na 3.0.0, viagens e orçamento
 * da casa. Ao publicar uma versão, congele a dela e acrescente em RELEASES. Nunca edite as antigas.
 */
import { BackupPayloadData, exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from '../backupRestore';
import { bootstrapDatabase } from '../bootstrap';
import { migrations } from '../migrations';
import { restoreFromCopy } from '../preUpdateCopy';
import v220 from './fixtures/banco-v2.2.0.json';
import v300 from './fixtures/banco-v3.0.0.json';
import v310 from './fixtures/banco-v3.1.0.json';
import { createBootstrappedDatabase, createTestDatabase, TestDatabase } from './support/sqliteSimulator';

type Row = Record<string, string | number | null>;
type Tables = Record<string, Row[]>;

interface Release {
  name: string;
  ddl: string[];
  tables: Tables;
  backup: BackupPayloadData;
  /** Tabelas retiradas depois: ficam no banco, sem uso, e não vão mais no backup */
  retired: string[];
  /** Colunas que o arquivo de backup daquela versão ainda não levava */
  notInOldFile: string[];
}

const RELEASES: Release[] = [
  {
    name: 'v2.2.0',
    ddl: v220.ddl,
    tables: v220.tables as unknown as Tables,
    backup: v220.backup as unknown as BackupPayloadData,
    retired: ['user_achievements'],
    // A v2.2.0 ainda não exportava a data da última edição
    notInOldFile: ['updated_at'],
  },
  {
    name: 'v3.0.0',
    ddl: v300.ddl,
    tables: v300.tables as unknown as Tables,
    backup: v300.backup as unknown as BackupPayloadData,
    retired: [],
    notInOldFile: [],
  },
  {
    name: 'v3.1.0',
    ddl: v310.ddl,
    tables: v310.tables as unknown as Tables,
    backup: v310.backup as unknown as BackupPayloadData,
    retired: [],
    notInOldFile: [],
  },
];

const BACKUP_TABLES = [
  'accounts', 'categories', 'payment_methods', 'transactions', 'fixed_expenses', 'savings_goals', 'credit_cards',
  'house_budgets', 'spending_events',
];
/** O arquivo pode ir para a nuvem, então o caminho da foto do comprovante não vai nele. */
const NOT_IN_FILE = ['receipt_uri'];

describe.each(RELEASES)('$name → versão atual', ({ ddl, tables, backup, retired, notInOldFile }) => {
  function openOld(): TestDatabase {
    const db = createTestDatabase();
    db.raw.exec('PRAGMA foreign_keys = OFF');
    db.raw.exec('CREATE TABLE migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)');
    for (const sql of ddl) db.raw.exec(sql);
    for (const [table, rows] of Object.entries(tables)) {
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

  const columns = (table: string, omit: string[]) => Object.keys(tables[table][0]).filter((c) => !omit.includes(c));
  /** Linhas da tabela só com as colunas que a versão antiga tinha, em ordem estável. */
  const rowsAsOld = (db: TestDatabase, table: string, omit: string[] = []): string[] => {
    const cols = columns(table, omit);
    return (db.raw.prepare(`SELECT ${cols.join(', ')} FROM ${table}`).all() as Row[])
      .map((r) => JSON.stringify(cols.map((c) => r[c])))
      .sort();
  };
  const expected = (table: string, omit: string[] = []) =>
    tables[table].map((r) => JSON.stringify(columns(table, omit).map((c) => r[c]))).sort();

  const userTables = Object.keys(tables).filter((t) => t !== 'migrations' && t !== 'app_settings' && !retired.includes(t));
  const backupTables = BACKUP_TABLES.filter((t) => tables[t]);

  describe('atualização no lugar', () => {
    let db: TestDatabase;
    beforeEach(async () => {
      db = openOld();
      await bootstrapDatabase(db);
    });

    it.each(userTables)('%s: nenhuma linha some nem muda', (table) => {
      expect(rowsAsOld(db, table)).toEqual(expected(table));
    });

    it('preferências e pareamento do casal continuam como estavam', () => {
      const now = new Map(
        (db.raw.prepare('SELECT key, value FROM app_settings').all() as Row[]).map((r) => [r.key, r.value])
      );
      for (const { key, value } of tables.app_settings) expect([key, now.get(key as string)]).toEqual([key, value]);
    });

    it('chega à última versão sem chave estrangeira quebrada', () => {
      const { v } = db.raw.prepare('SELECT MAX(version) AS v FROM migrations').get() as { v: number };
      expect(v).toBe(Math.max(...migrations.map((m) => m.version)));
      expect(db.raw.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
      expect(db.raw.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
    });

    it('abrir de novo não muda nada', async () => {
      await bootstrapDatabase(db);
      for (const table of userTables) expect([table, rowsAsOld(db, table)]).toEqual([table, expected(table)]);
    });

    it('o backup feito depois de atualizar restaura os mesmos dados', async () => {
      const json = JSON.parse(await exportDatabaseToBackupJSON(db)) as BackupPayloadData;
      const other = await createBootstrappedDatabase();
      await other.withTransactionAsync(() => replaceDatabaseDataFromBackup(other, json));
      for (const table of backupTables) {
        expect([table, rowsAsOld(other, table, NOT_IN_FILE)]).toEqual([table, expected(table, NOT_IN_FILE)]);
      }
    });
  });

  it('a cópia automática feita antes da atualização volta tudo, inclusive o vínculo com as fotos', async () => {
    const main = await createBootstrappedDatabase();
    await restoreFromCopy(main, openOld());
    for (const table of backupTables) expect([table, rowsAsOld(main, table)]).toEqual([table, expected(table)]);
  });

  it('o arquivo de backup salvo naquela versão restaura na atual', async () => {
    const db = await createBootstrappedDatabase();
    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, backup));
    const omit = [...NOT_IN_FILE, ...notInOldFile];
    for (const table of backupTables) {
      expect([table, rowsAsOld(db, table, omit)]).toEqual([table, expected(table, omit)]);
    }
  });
});

it('conquistas, retiradas na 3.0.0, são ignoradas num backup antigo', async () => {
  expect((v220.backup as { userAchievements: unknown[] }).userAchievements.length).toBeGreaterThan(0);
  const db = await createBootstrappedDatabase();
  await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, RELEASES[0].backup));
  expect(db.raw.prepare("SELECT 1 FROM sqlite_master WHERE name = 'user_achievements'").get()).toBeUndefined();
});
