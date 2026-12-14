/**
 * Atualização de bancos reais vindos de versões anteriores do app.
 *
 * As fixtures (`fixtures/legacySchemas.json`) são o DDL exato que cada versão
 * histórica deixava no aparelho, gerado rodando o schema/migrações daquele commit:
 * - 1f58d13: v7 do APK v2.0 (Equilibra). Essa v7 ainda NÃO criava
 *   payment_methods.account_id nem os pesos personalizados do casal; a v7 foi
 *   reeditada depois (9126660) sem trocar o número da versão.
 * - 9126660: v7 da etapa-1.
 * - 37a57f2 … b5ad815: baseline v8 e cada migração seguinte (v10 … v15).
 */
import initialUserBackup from '../../data/initialUserBackup.json';
import { BackupPayloadData, exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from '../backupRestore';
import { bootstrapDatabase } from '../bootstrap';
import { migrations } from '../migrations';
import { parseTableColumns, TABLES_SQL } from '../schema';
import legacySchemas from './fixtures/legacySchemas.json';
import { createTestDatabase, TestDatabase } from './support/sqliteSimulator';

interface LegacySchema {
  commit: string;
  label: string;
  versions: number[];
  ddl: string[];
}

const LEGACY = legacySchemas as LegacySchema[];
const LATEST_VERSION = Math.max(...migrations.map((m) => m.version));

const fixture = (commit: string): LegacySchema => {
  const found = LEGACY.find((f) => f.commit === commit);
  if (!found) throw new Error(`fixture ${commit} não encontrada`);
  return found;
};

/** Recria no simulador o banco exatamente como a versão antiga o deixou. */
function openLegacyDatabase(schema: LegacySchema, versions = schema.versions): TestDatabase {
  const db = createTestDatabase();
  db.raw.exec('CREATE TABLE migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)');
  for (const sql of schema.ddl) db.raw.exec(sql);
  const stamp = db.raw.prepare('INSERT INTO migrations (version, applied_at) VALUES (?, 0)');
  for (const v of versions) stamp.run(v);
  return db;
}

/** Dados do usuário só com colunas que existem em todas as versões. */
function insertUserData(db: TestDatabase): void {
  db.raw.exec(`
    INSERT INTO accounts (id, name, type, balance, created_at) VALUES
      ('acc-user-bank', 'Banco do Usuário', 'checking', 1234.56, 1),
      ('acc-user-cash', 'Carteira do Usuário', 'cash', 78.9, 1);
    INSERT INTO categories (id, name, classification, icon, color, display_order) VALUES
      ('cat-user-food', 'Comida', 'despesa_variavel', 'restaurant', '#F59E0B', 1),
      ('cat-user-salary', 'Salário', 'receita', 'cash', '#10B981', 2);
    INSERT INTO payment_methods (id, name, icon, color) VALUES
      ('pm-user-ted', 'TED do Usuário', 'swap-horizontal', '#06B6D4');
    INSERT INTO credit_cards (id, name, credit_limit, closing_day, due_day, color, created_at, account_id) VALUES
      ('card-user', 'Cartão do Usuário', 5000, 3, 10, '#8B5CF6', 1, 'acc-user-bank');
    INSERT INTO transactions (id, title, amount, date, classification, category_id, category_name,
      category_icon, category_color, payment_method_id, payment_method_name, created_at, account_id, is_shared, paid_by)
    VALUES
      ('tx-user-1', 'Mercado', 250.4, '2026-10-05', 'despesa_variavel', 'cat-user-food', 'Comida',
        'restaurant', '#F59E0B', 'pm-user-ted', 'TED do Usuário', 1, 'acc-user-bank', 1, 'me'),
      ('tx-user-2', 'Salário', 5000, '2026-10-01', 'receita', 'cat-user-salary', 'Salário',
        'cash', '#10B981', NULL, NULL, 2, 'acc-user-bank', 0, 'me'),
      ('tx-user-3', 'Feira', 33.1, '2026-10-06', 'despesa_variavel', 'cat-user-food', 'Comida',
        'restaurant', '#F59E0B', NULL, NULL, 3, 'acc-user-cash', 0, 'me');
  `);
}

const snapshotUserData = (db: TestDatabase) => ({
  accounts: db.raw
    .prepare("SELECT id, name, type, balance FROM accounts WHERE id LIKE 'acc-user-%' ORDER BY id")
    .all(),
  categories: db.raw
    .prepare("SELECT id, name, classification FROM categories WHERE id LIKE 'cat-user-%' ORDER BY id")
    .all(),
  paymentMethods: db.raw.prepare("SELECT id, name FROM payment_methods WHERE id LIKE 'pm-user-%'").all(),
  cards: db.raw.prepare("SELECT id, credit_limit, account_id FROM credit_cards WHERE id = 'card-user'").all(),
  transactions: db.raw
    .prepare(
      `SELECT id, title, amount, date, classification, category_id, account_id, is_shared, paid_by
       FROM transactions WHERE id LIKE 'tx-user-%' ORDER BY id`
    )
    .all(),
});

type Shape = { columns: Record<string, string[]>; indexes: string[]; triggers: string[] };

function schemaShape(db: TestDatabase): Shape {
  const objects = db.raw
    .prepare("SELECT type, name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name")
    .all() as { type: string; name: string }[];
  const columns: Record<string, string[]> = {};
  for (const { name } of objects.filter((o) => o.type === 'table')) {
    columns[name] = (db.raw.prepare(`PRAGMA table_info(${name})`).all() as { name: string }[])
      .map((c) => c.name)
      .sort();
  }
  return {
    columns,
    indexes: objects.filter((o) => o.type === 'index').map((o) => o.name),
    triggers: objects.filter((o) => o.type === 'trigger').map((o) => o.name),
  };
}

/** Tudo o que um banco novo tem precisa existir no banco atualizado. */
function expectSameShapeAsFreshInstall(db: TestDatabase, fresh: Shape): void {
  const upgraded = schemaShape(db);
  for (const [table, cols] of Object.entries(fresh.columns)) {
    expect({ table, columns: upgraded.columns[table] }).toEqual({ table, columns: cols });
  }
  expect(upgraded.indexes).toEqual(expect.arrayContaining(fresh.indexes));
  expect(upgraded.triggers).toEqual(expect.arrayContaining(fresh.triggers));
}

const maxVersion = (db: TestDatabase) =>
  (db.raw.prepare('SELECT MAX(version) AS v FROM migrations').get() as { v: number }).v;

let freshShape: Shape;

beforeAll(async () => {
  const fresh = createTestDatabase();
  await bootstrapDatabase(fresh);
  freshShape = schemaShape(fresh);
});

describe('leitura das colunas do schema (base do reparo)', () => {
  it('parseTableColumns enxerga exatamente as colunas de cada tabela de um banco novo', () => {
    const parsed = parseTableColumns(TABLES_SQL);
    for (const [table, columns] of parsed) {
      expect({ table, columns: columns.map((c) => c.name).sort() }).toEqual({
        table,
        columns: freshShape.columns[table],
      });
    }
    // toda tabela do schema (fora as de migrações) foi lida
    const fromMigrations = ['migrations'];
    expect([...parsed.keys()].sort()).toEqual(
      Object.keys(freshShape.columns).filter((t) => !fromMigrations.includes(t)).sort()
    );
  });
});

describe('instalação limpa', () => {
  it('cria o schema completo a partir do backup inicial', async () => {
    const db = createTestDatabase();
    await bootstrapDatabase(db, initialUserBackup as unknown as BackupPayloadData);
    expectSameShapeAsFreshInstall(db, freshShape);
    expect(maxVersion(db)).toBe(LATEST_VERSION);
  });

  it('é idempotente: abrir de novo não altera nada', async () => {
    const db = createTestDatabase();
    await bootstrapDatabase(db);
    insertUserData(db);
    const before = snapshotUserData(db);
    await bootstrapDatabase(db);
    expect(snapshotUserData(db)).toEqual(before);
    expectSameShapeAsFreshInstall(db, freshShape);
  });
});

describe('atualização de bancos antigos preservando os dados', () => {
  it.each(LEGACY.map((f) => [f.label, f.commit]))('%s (%s)', async (_label, commit) => {
    const db = openLegacyDatabase(fixture(commit));
    insertUserData(db);
    const before = snapshotUserData(db);

    await bootstrapDatabase(db);

    expectSameShapeAsFreshInstall(db, freshShape);
    expect(maxVersion(db)).toBe(LATEST_VERSION);
    expect(snapshotUserData(db)).toEqual(before);
  });

  it('v7 do APK v2.0: o boot não falha com "no such column: account_id"', async () => {
    const db = openLegacyDatabase(fixture('1f58d13'));
    insertUserData(db);
    await expect(bootstrapDatabase(db)).resolves.toBeUndefined();
    const pmCols = (db.raw.prepare('PRAGMA table_info(payment_methods)').all() as { name: string }[]).map(
      (c) => c.name
    );
    expect(pmCols).toContain('account_id');
  });
});

describe('versão já avançou mas a coluna ficou faltando', () => {
  it('tabelas da v7 do APK v2.0 com migrations já marcadas até a última versão', async () => {
    const legacy = fixture('1f58d13');
    const versions = [...legacy.versions, 8, ...migrations.map((m) => m.version)];
    const db = openLegacyDatabase(legacy, versions);
    insertUserData(db);
    const before = snapshotUserData(db);

    await bootstrapDatabase(db);

    expectSameShapeAsFreshInstall(db, freshShape);
    expect(snapshotUserData(db)).toEqual(before);
  });

  it('banco na v15 sem payment_methods.account_id', async () => {
    const v15 = fixture('b5ad815');
    const broken: LegacySchema = {
      ...v15,
      ddl: v15.ddl
        .filter((sql) => !sql.includes('idx_payment_methods_account'))
        .map((sql) =>
          sql.startsWith('CREATE TABLE payment_methods')
            ? sql.replace(/,\s*account_id TEXT REFERENCES accounts\(id\) ON DELETE SET NULL/, '')
            : sql
        ),
    };
    const pmDdl = broken.ddl.find((sql) => sql.startsWith('CREATE TABLE payment_methods'));
    expect(pmDdl).not.toMatch(/account_id/);

    const db = openLegacyDatabase(broken);
    insertUserData(db);
    const before = snapshotUserData(db);

    await bootstrapDatabase(db);

    expectSameShapeAsFreshInstall(db, freshShape);
    expect(snapshotUserData(db)).toEqual(before);
  });
});

describe('restauração de backup', () => {
  it('restaura num banco antigo ainda não reparado (sem account_id em payment_methods)', async () => {
    const source = createTestDatabase();
    await bootstrapDatabase(source);
    insertUserData(source);
    const backup = JSON.parse(await exportDatabaseToBackupJSON(source)) as BackupPayloadData;

    const legacy = fixture('1f58d13');
    const db = openLegacyDatabase(legacy, [...legacy.versions, 8, ...migrations.map((m) => m.version)]);
    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, backup));

    expect(snapshotUserData(db)).toEqual(snapshotUserData(source));
  });

  it('aceita backup antigo sem os campos novos (accountId, pesos do casal)', async () => {
    const source = createTestDatabase();
    await bootstrapDatabase(source);
    insertUserData(source);
    const backup = JSON.parse(await exportDatabaseToBackupJSON(source)) as BackupPayloadData;
    const strip = <T extends object>(rows: T[] | undefined, keys: string[]) =>
      (rows ?? []).map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !keys.includes(k))) as T);
    const oldBackup = {
      ...backup,
      paymentMethods: strip(backup.paymentMethods, ['accountId']),
      transactions: strip(backup.transactions, ['customMyWeightPct', 'customPartnerWeightPct', 'closureId']),
    } as BackupPayloadData;

    const db = openLegacyDatabase(fixture('1f58d13'));
    await bootstrapDatabase(db);
    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, oldBackup));

    expect(snapshotUserData(db)).toEqual(snapshotUserData(source));
  });
});
