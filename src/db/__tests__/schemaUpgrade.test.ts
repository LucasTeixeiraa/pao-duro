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
import * as v23 from '../migrations/v23_household';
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

describe('v18: fila de notificações e vínculo por instituição', () => {
  const columnsOf = (db: TestDatabase, table: string) =>
    (db.raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);

  const INBOX_COLUMNS = [
    'id', 'raw_hash', 'source_package', 'institution', 'modality', 'intent', 'amount_cents',
    'merchant', 'merchant_norm', 'last_digits', 'occurred_at', 'raw_text', 'status',
    'account_id', 'credit_card_id', 'category_id', 'subcategory', 'is_shared', 'requires_review',
    'duplicate_of_tx_id', 'merged_into_id', 'transaction_id', 'approval_batch_id',
    'created_at', 'updated_at',
  ];

  it('v17 (primeira versão pública) sobe para a v18 com a fila e as colunas novas', async () => {
    const db = openLegacyDatabase(fixture('8a4b3c4'));
    insertUserData(db);
    const before = snapshotUserData(db);

    await bootstrapDatabase(db);

    expect(LATEST_VERSION).toBeGreaterThanOrEqual(18);
    expect(columnsOf(db, 'notification_inbox')).toEqual(expect.arrayContaining(INBOX_COLUMNS));
    expect(columnsOf(db, 'accounts')).toEqual(expect.arrayContaining(['institution', 'modality']));
    expect(columnsOf(db, 'credit_cards')).toContain('institution');
    expect(snapshotUserData(db)).toEqual(before);
  });

  it('raw_hash é único: a mesma notificação não entra duas vezes', async () => {
    const db = createTestDatabase();
    await bootstrapDatabase(db);
    const insert = db.raw.prepare(
      `INSERT OR IGNORE INTO notification_inbox
         (id, raw_hash, source_package, institution, intent, amount_cents, occurred_at, raw_text, created_at, updated_at)
       VALUES (?, 'h1', 'com.nu.production', 'nubank', 'compra', 1000, 1, 't', 1, 1)`
    );
    insert.run('n1');
    insert.run('n2');
    expect((db.raw.prepare('SELECT COUNT(*) AS n FROM notification_inbox').get() as { n: number }).n).toBe(1);
    const row = db.raw.prepare('SELECT status, is_shared, requires_review FROM notification_inbox').get();
    expect(row).toEqual({ status: 'pending', is_shared: 0, requires_review: 0 });
  });

  it('o backup leva instituição e modalidade de contas e cartões, mas nunca a fila', async () => {
    const source = createTestDatabase();
    await bootstrapDatabase(source);
    insertUserData(source);
    source.raw.exec(`
      UPDATE accounts SET institution = 'swile', modality = 'voucher' WHERE id = 'acc-user-bank';
      UPDATE credit_cards SET institution = 'nubank' WHERE id = 'card-user';
      INSERT INTO notification_inbox
        (id, raw_hash, source_package, institution, intent, amount_cents, occurred_at, raw_text, created_at, updated_at)
      VALUES ('n1', 'h1', 'com.nu.production', 'nubank', 'compra', 1000, 1, 't', 1, 1);
    `);
    const json = await exportDatabaseToBackupJSON(source);
    expect(json).not.toMatch(/notification|raw_hash|rawHash/i);
    const backup = JSON.parse(json) as BackupPayloadData;

    const target = createTestDatabase();
    await bootstrapDatabase(target);
    target.raw.exec(`
      INSERT INTO notification_inbox
        (id, raw_hash, source_package, institution, intent, amount_cents, occurred_at, raw_text, created_at, updated_at)
      VALUES ('n-local', 'h-local', 'com.nu.production', 'nubank', 'compra', 500, 1, 't', 1, 1);
    `);
    await target.withTransactionAsync(() => replaceDatabaseDataFromBackup(target, backup));

    expect(target.raw.prepare("SELECT institution, modality FROM accounts WHERE id = 'acc-user-bank'").get()).toEqual({
      institution: 'swile',
      modality: 'voucher',
    });
    expect(target.raw.prepare("SELECT institution FROM credit_cards WHERE id = 'card-user'").get()).toEqual({
      institution: 'nubank',
    });
    // A fila é estado do aparelho: restaurar começa com ela vazia
    expect((target.raw.prepare('SELECT COUNT(*) AS n FROM notification_inbox').get() as { n: number }).n).toBe(0);
  });

  it('backup antigo sem instituição restaura com o vínculo vazio', async () => {
    const source = createTestDatabase();
    await bootstrapDatabase(source);
    insertUserData(source);
    const backup = JSON.parse(await exportDatabaseToBackupJSON(source)) as BackupPayloadData;
    const strip = <T extends object>(rows: T[] | undefined, keys: string[]) =>
      (rows ?? []).map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !keys.includes(k))) as T);
    const oldBackup = {
      ...backup,
      accounts: strip(backup.accounts, ['institution', 'modality']),
      creditCards: strip(backup.creditCards, ['institution']),
    } as BackupPayloadData;

    const db = createTestDatabase();
    await bootstrapDatabase(db);
    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, oldBackup));

    expect(db.raw.prepare("SELECT institution, modality FROM accounts WHERE id = 'acc-user-bank'").get()).toEqual({
      institution: null,
      modality: null,
    });
    expect(snapshotUserData(db)).toEqual(snapshotUserData(source));
  });
});

describe('v19: external_id dos lançamentos', () => {
  const columnsOf = (db: TestDatabase, table: string) =>
    (db.raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);

  it('v17 sobe para a v19 com transactions.external_id, sem mexer nos dados', async () => {
    const db = openLegacyDatabase(fixture('8a4b3c4'));
    insertUserData(db);
    const before = snapshotUserData(db);
    await bootstrapDatabase(db);
    expect(LATEST_VERSION).toBeGreaterThanOrEqual(19);
    expect(columnsOf(db, 'transactions')).toContain('external_id');
    expect(snapshotUserData(db)).toEqual(before);
  });

  it('banco novo já nasce com a coluna', async () => {
    const db = createTestDatabase();
    await bootstrapDatabase(db);
    expect(columnsOf(db, 'transactions')).toContain('external_id');
  });

  it('o backup leva o external_id e um backup antigo sem ele restaura com null', async () => {
    const source = createTestDatabase();
    await bootstrapDatabase(source);
    insertUserData(source);
    const txId = (source.raw.prepare('SELECT id FROM transactions LIMIT 1').get() as { id: string }).id;
    source.raw.prepare('UPDATE transactions SET external_id = ? WHERE id = ?').run('fit-123', txId);
    const backup = JSON.parse(await exportDatabaseToBackupJSON(source)) as BackupPayloadData;

    const target = createTestDatabase();
    await bootstrapDatabase(target);
    await target.withTransactionAsync(() => replaceDatabaseDataFromBackup(target, backup));
    expect(target.raw.prepare('SELECT external_id FROM transactions WHERE id = ?').get(txId)).toEqual({
      external_id: 'fit-123',
    });

    const oldBackup = {
      ...backup,
      transactions: backup.transactions.map((t) => {
        const { externalId: _drop, ...rest } = t as typeof t & { externalId?: string };
        return rest;
      }),
    } as BackupPayloadData;
    const old = createTestDatabase();
    await bootstrapDatabase(old);
    await old.withTransactionAsync(() => replaceDatabaseDataFromBackup(old, oldBackup));
    expect(old.raw.prepare('SELECT external_id FROM transactions WHERE id = ?').get(txId)).toEqual({
      external_id: null,
    });
  });
});

describe('v20: aporte programado nas caixinhas', () => {
  const columnsOf = (db: TestDatabase, table: string) =>
    (db.raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
  const AUTO = ['auto_amount', 'auto_day', 'auto_account_id'];

  it('v17 sobe para a v20 com as colunas do aporte, sem mexer nos dados', async () => {
    const db = openLegacyDatabase(fixture('8a4b3c4'));
    insertUserData(db);
    const before = snapshotUserData(db);
    await bootstrapDatabase(db);
    expect(LATEST_VERSION).toBeGreaterThanOrEqual(20);
    expect(columnsOf(db, 'savings_goals')).toEqual(expect.arrayContaining(AUTO));
    expect(snapshotUserData(db)).toEqual(before);
  });

  it('banco novo já nasce com as colunas', async () => {
    const db = createTestDatabase();
    await bootstrapDatabase(db);
    expect(columnsOf(db, 'savings_goals')).toEqual(expect.arrayContaining(AUTO));
  });

  it('o backup leva o aporte e um backup antigo sem ele restaura com null', async () => {
    const source = createTestDatabase();
    await bootstrapDatabase(source);
    source.raw.exec(`
      INSERT INTO accounts (id, name, type, balance, created_at) VALUES ('acc-a', 'Banco', 'checking', 0, 1);
      INSERT INTO savings_goals (id, name, target_amount, current_amount, color, icon, created_at, auto_amount, auto_day, auto_account_id)
        VALUES ('goal-a', 'Viagem', 5000, 0, '#111111', 'airplane', 1, 300, 5, 'acc-a');
    `);
    const backup = JSON.parse(await exportDatabaseToBackupJSON(source)) as BackupPayloadData;
    const pick = (db: TestDatabase) =>
      db.raw.prepare("SELECT auto_amount, auto_day, auto_account_id FROM savings_goals WHERE id = 'goal-a'").get();

    const target = createTestDatabase();
    await bootstrapDatabase(target);
    await target.withTransactionAsync(() => replaceDatabaseDataFromBackup(target, backup));
    expect(pick(target)).toEqual({ auto_amount: 300, auto_day: 5, auto_account_id: 'acc-a' });

    const oldBackup = {
      ...backup,
      savingsGoals: (backup.savingsGoals ?? []).map((g) => {
        const { autoAmount: _a, autoDay: _d, autoAccountId: _c, ...rest } = g;
        return rest;
      }),
    } as BackupPayloadData;
    const old = createTestDatabase();
    await bootstrapDatabase(old);
    await old.withTransactionAsync(() => replaceDatabaseDataFromBackup(old, oldBackup));
    expect(pick(old)).toEqual({ auto_amount: null, auto_day: null, auto_account_id: null });
  });
});

describe('v21: caixinha que provisiona uma despesa anual', () => {
  const columnsOf = (db: TestDatabase, table: string) =>
    (db.raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
  const FIXED_SQL = `
    INSERT INTO fixed_expenses (id, title, amount, category_id, category_name, category_icon, category_color,
      recurrence, due_day, duration_mode, start_date, active, created_at)
      VALUES ('fx-a', 'IPVA', 1200, 'cat-a', 'Transporte', 'car', '#123456', 'anual', 10, 'indeterminada', '2026-02', 1, 1);
  `;
  const GOAL_SQL = `
    INSERT INTO savings_goals (id, name, target_amount, current_amount, color, icon, created_at, auto_day, provision_fixed_id)
      VALUES ('goal-a', 'IPVA', 0, 400, '#123456', 'car', 1, 5, 'fx-a');
  `;
  const pick = (db: TestDatabase) =>
    db.raw.prepare("SELECT provision_fixed_id FROM savings_goals WHERE id = 'goal-a'").get();

  it('v17 sobe para a v21 com a coluna da provisão, sem mexer nos dados', async () => {
    const db = openLegacyDatabase(fixture('8a4b3c4'));
    insertUserData(db);
    const before = snapshotUserData(db);
    await bootstrapDatabase(db);
    expect(LATEST_VERSION).toBeGreaterThanOrEqual(21);
    expect(columnsOf(db, 'savings_goals')).toContain('provision_fixed_id');
    expect(snapshotUserData(db)).toEqual(before);
  });

  it('banco novo já nasce com a coluna e apagar a fixa só desfaz o vínculo', async () => {
    const db = createTestDatabase();
    await bootstrapDatabase(db);
    expect(columnsOf(db, 'savings_goals')).toContain('provision_fixed_id');
    db.raw.exec(FIXED_SQL + GOAL_SQL);
    db.raw.exec("DELETE FROM fixed_expenses WHERE id = 'fx-a'");
    expect(db.raw.prepare("SELECT current_amount, provision_fixed_id FROM savings_goals WHERE id = 'goal-a'").get())
      .toEqual({ current_amount: 400, provision_fixed_id: null });
  });

  it('o backup leva o vínculo e um backup antigo sem ele restaura com null', async () => {
    const source = createTestDatabase();
    await bootstrapDatabase(source);
    source.raw.exec(FIXED_SQL + GOAL_SQL);
    const backup = JSON.parse(await exportDatabaseToBackupJSON(source)) as BackupPayloadData;

    const target = createTestDatabase();
    await bootstrapDatabase(target);
    await target.withTransactionAsync(() => replaceDatabaseDataFromBackup(target, backup));
    expect(pick(target)).toEqual({ provision_fixed_id: 'fx-a' });

    const oldBackup = {
      ...backup,
      savingsGoals: (backup.savingsGoals ?? []).map((g) => {
        const { provisionFixedId: _p, ...rest } = g;
        return rest;
      }),
    } as BackupPayloadData;
    const old = createTestDatabase();
    await bootstrapDatabase(old);
    await old.withTransactionAsync(() => replaceDatabaseDataFromBackup(old, oldBackup));
    expect(pick(old)).toEqual({ provision_fixed_id: null });
  });
});

describe('v22: forma de pagamento na fila de avisos', () => {
  const columnsOf = (db: TestDatabase) =>
    (db.raw.prepare('PRAGMA table_info(notification_inbox)').all() as { name: string }[]).map((c) => c.name);

  it('banco antigo sobe com a coluna, sem mexer nos dados', async () => {
    const db = openLegacyDatabase(fixture('8a4b3c4'));
    insertUserData(db);
    const before = snapshotUserData(db);
    await bootstrapDatabase(db);
    expect(LATEST_VERSION).toBeGreaterThanOrEqual(22);
    expect(columnsOf(db)).toContain('payment_method_id');
    expect(snapshotUserData(db)).toEqual(before);
  });

  it('banco novo já nasce com a coluna e apagar a forma não apaga o aviso', async () => {
    const db = createTestDatabase();
    await bootstrapDatabase(db);
    db.raw.exec(`
      INSERT INTO payment_methods (id, name, icon, color, display_order) VALUES ('pm-a', 'Vale', 'card', '#111111', 9);
      INSERT INTO notification_inbox (id, raw_hash, source_package, institution, intent, amount_cents, occurred_at, raw_text, created_at, updated_at, payment_method_id)
        VALUES ('ntf-a', 'h', 'p', 'nubank', 'compra', 100, 1, 't', 1, 1, 'pm-a');
      DELETE FROM payment_methods WHERE id = 'pm-a';
    `);
    expect(db.raw.prepare("SELECT payment_method_id FROM notification_inbox WHERE id = 'ntf-a'").get()).toEqual({
      payment_method_id: null,
    });
  });
});

describe('v23: uma renda só e orçamento da casa', () => {
  it('banco antigo sobe com a coluna e a tabela, sem mexer nos dados', async () => {
    const db = openLegacyDatabase(fixture('8a4b3c4'));
    insertUserData(db);
    const before = snapshotUserData(db);
    await bootstrapDatabase(db);
    expect(LATEST_VERSION).toBeGreaterThanOrEqual(23);
    expect(snapshotUserData(db)).toEqual(before);
    expect(db.raw.prepare('SELECT count(*) AS n FROM transactions WHERE house_funding IS NOT NULL').get()).toEqual({ n: 0 });
    expect(db.raw.prepare('SELECT count(*) AS n FROM house_budgets').get()).toEqual({ n: 0 });
  });

  it('a migration sozinha, sem o reparo do boot, também acrescenta tudo', async () => {
    const db = createTestDatabase();
    await bootstrapDatabase(db);
    db.raw.exec(`
      DROP TRIGGER trg_tx_touch_house_funding;
      ALTER TABLE transactions DROP COLUMN house_funding;
      DROP TABLE house_budgets;
    `);
    await v23.up(db);
    await v23.up(db);
    const names = (db.raw.prepare("SELECT name FROM sqlite_master WHERE name IN ('house_budgets', 'trg_tx_touch_house_funding')").all() as { name: string }[]).map((r) => r.name);
    expect(names.sort()).toEqual(['house_budgets', 'trg_tx_touch_house_funding']);
    expect((db.raw.prepare('PRAGMA table_info(transactions)').all() as { name: string }[]).some((c) => c.name === 'house_funding')).toBe(true);
  });
});

describe('v24: viagens e eventos', () => {
  it('banco antigo sobe com a coluna e a tabela, sem mexer nos dados', async () => {
    const db = openLegacyDatabase(fixture('8a4b3c4'));
    insertUserData(db);
    const before = snapshotUserData(db);
    await bootstrapDatabase(db);
    expect(LATEST_VERSION).toBeGreaterThanOrEqual(24);
    expect(snapshotUserData(db)).toEqual(before);
    expect(db.raw.prepare('SELECT count(*) AS n FROM transactions WHERE event_id IS NOT NULL').get()).toEqual({ n: 0 });
    expect(db.raw.prepare('SELECT count(*) AS n FROM spending_events').get()).toEqual({ n: 0 });
  });
});

describe('v25: contas fixas ignoradas', () => {
  it('banco antigo sobe com a tabela, sem mexer nos dados', async () => {
    const db = openLegacyDatabase(fixture('8a4b3c4'));
    insertUserData(db);
    const before = snapshotUserData(db);
    await bootstrapDatabase(db);
    expect(LATEST_VERSION).toBeGreaterThanOrEqual(25);
    expect(snapshotUserData(db)).toEqual(before);
    expect(db.raw.prepare('SELECT count(*) AS n FROM fixed_expense_skips').get()).toEqual({ n: 0 });
  });
});
