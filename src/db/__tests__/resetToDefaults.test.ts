/**
 * Reset "Restaurar padrões" (skill two-device-sync-tdd, caso 4): uma transação só,
 * termina no seedEssentials e não deixa dados do casal nem tombstones para trás.
 */
import { BackupPayloadData, replaceDatabaseDataFromBackup } from '../backupRestore';
import { resetDatabaseToDefaults } from '../reset';
import { TransactionRepository } from '../repositories/TransactionRepository';
import { createBootstrappedDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

let db: TestDatabase;

const countOf = async (table: string) =>
  (await db.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM ${table}`))!.n;

beforeEach(async () => {
  db = await createBootstrappedDatabase();
  for (const [k, v] of [
    ['couple_sync_folder_id', 'folder'],
    ['couple_device_role', 'userA'],
    ['couple_partner_name', 'B'],
    ['couple_secret_key', 'k'],
    ['privacy_mode', '1'],
  ]) {
    await db.runAsync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [k, v]);
  }
  await insertCategory(db, 'cat-mercado', 'Mercado');
  await TransactionRepository.insert(db, {
    id: 'tx-1',
    title: 'Mercado',
    amount: 100,
    date: '2026-11-10',
    classification: 'despesa_variavel',
    categoryId: 'cat-mercado',
    categoryName: 'Mercado',
    categoryIcon: 'cart',
    categoryColor: '#10B981',
    accountId: 'acc-main',
    isShared: true,
    paidBy: 'me',
    createdAt: Date.now(),
  });
  const now = Date.now();
  await db.runAsync(
    `INSERT INTO couple_goals (id, name, target_amount, created_at, updated_at) VALUES ('g1', 'Viagem', 1000, ?, ?)`,
    [now, now]
  );
  await db.runAsync(
    `INSERT INTO couple_split_rules (id, category_id, mode, my_pct, created_at, updated_at)
     VALUES ('r1', 'cat-mercado', 'fixed', 60, ?, ?)`,
    [now, now]
  );
  await db.runAsync(
    `INSERT INTO closures (id, kind, scope_mode, period_start, period_end, created_at)
     VALUES ('c1', 'month_close', 'custom_range', '2026-10-01', '2026-10-31', ?)`,
    [now]
  );
  await db.runAsync(
    `INSERT INTO couple_settlements (id, month_key, updated_at) VALUES ('s1', '2026-10', ?)`,
    [now]
  );
});

afterEach(() => jest.restoreAllMocks());

describe('resetDatabaseToDefaults', () => {
  it('limpa dados do casal, mantém categorias técnicas, tags, conquistas e contas padrão', async () => {
    await TransactionRepository.delete(db, 'tx-1'); // gera tombstone
    expect(await countOf('sync_tombstones')).toBe(1);

    await resetDatabaseToDefaults(db);

    for (const table of [
      'transactions',
      'couple_goals',
      'couple_split_rules',
      'closures',
      'couple_settlements',
      'sync_tombstones',
    ]) {
      expect([table, await countOf(table)]).toEqual([table, 0]);
    }
    const ids = (await db.getAllAsync<{ id: string }>('SELECT id FROM categories')).map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['cat-transferencia', 'cat-ajuste', 'cat-fatura']));
    expect(ids).not.toContain('cat-mercado');
    expect(await countOf('tags')).toBeGreaterThan(0);
    expect(await countOf('user_achievements')).toBeGreaterThan(0);
    expect(await countOf('payment_methods')).toBeGreaterThan(0);
    const accounts = (await db.getAllAsync<{ id: string; balance: number }>('SELECT id, balance FROM accounts'))
      .map((a) => a.id);
    expect(accounts).toEqual(expect.arrayContaining(['acc-main', 'acc-reserva']));
    const privacy = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_settings WHERE key = 'privacy_mode'");
    expect(privacy?.value).not.toBe('1');
    // Pareamento é do aparelho: o reset não desfaz
    const role = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_settings WHERE key = 'couple_device_role'");
    expect(role?.value).toBe('userA');
  });

  it('transferência e ajuste de saldo gravam logo depois do reset', async () => {
    await resetDatabaseToDefaults(db);
    await TransactionRepository.insert(db, {
      title: 'Transferência',
      amount: 10,
      date: '2026-11-25',
      classification: 'transferencia_interna',
      transferType: 'bank_to_bank',
      categoryId: 'cat-transferencia',
      categoryName: 'Transferência',
      categoryIcon: 'swap-horizontal',
      categoryColor: '#64748B',
      accountId: 'acc-main',
      destinationAccountId: 'acc-reserva',
      createdAt: Date.now(),
    });
    await TransactionRepository.insert(db, {
      title: 'Ajuste',
      amount: 50,
      date: '2026-11-25',
      classification: 'ajuste_saldo',
      categoryId: 'cat-ajuste',
      categoryName: 'Ajuste de saldo',
      categoryIcon: 'build',
      categoryColor: '#64748B',
      accountId: 'acc-main',
      createdAt: Date.now(),
    });
    const balances = Object.fromEntries(
      (await db.getAllAsync<{ id: string; balance: number }>('SELECT id, balance FROM accounts')).map((a) => [
        a.id,
        a.balance,
      ])
    );
    expect(balances['acc-main']).toBe(40);
    expect(balances['acc-reserva']).toBe(10);
  });

  it('erro no meio deixa o banco exatamente como antes', async () => {
    const snapshot = async () => ({
      tx: await countOf('transactions'),
      cats: await countOf('categories'),
      goals: await countOf('couple_goals'),
      rules: await countOf('couple_split_rules'),
      closures: await countOf('closures'),
      badges: await countOf('user_achievements'),
    });
    const before = await snapshot();
    const original = db.runAsync.bind(db);
    jest.spyOn(db, 'runAsync').mockImplementation(((sql: string, ...args: unknown[]) =>
      sql.includes('INTO user_achievements')
        ? Promise.reject(new Error('falha forçada'))
        : (original as (s: string, ...a: unknown[]) => ReturnType<typeof original>)(sql, ...args)) as typeof db.runAsync);

    await expect(resetDatabaseToDefaults(db)).rejects.toThrow('falha forçada');
    jest.restoreAllMocks();
    expect(await snapshot()).toEqual(before);
  });

  it('nasce genérico: contas sem marca de banco, categorias neutras e zero lançamentos', async () => {
    await resetDatabaseToDefaults(db);

    const accounts = await db.getAllAsync<{ id: string; name: string; type: string; balance: number }>(
      'SELECT id, name, type, balance FROM accounts ORDER BY display_order'
    );
    expect(accounts.map((a) => [a.id, a.name, a.type])).toEqual([
      ['acc-main', 'Conta Corrente', 'checking'],
      ['acc-reserva', 'Reserva / Poupança', 'investment'],
      ['acc-voucher', 'Vale Alimentação / Refeição', 'voucher'],
      ['acc-cash', 'Dinheiro', 'cash'],
    ]);
    expect(accounts.every((a) => a.balance === 0)).toBe(true);
    expect(await countOf('transactions')).toBe(0);

    const subs = (
      await db.getAllAsync<{ name: string }>(
        "SELECT name FROM category_subcategories WHERE category_id = 'cat-presentes'"
      )
    ).map((r) => r.name);
    expect(subs).toContain('Parceiro(a)');
    expect(subs).not.toContain('Namorada');
  });

  it('restaurar backup que já traz contas não acrescenta as contas padrão', async () => {
    const data: BackupPayloadData = {
      version: 8,
      categories: [{ id: 'cat-x', name: 'X', classification: 'despesa_variavel', icon: 'cart', color: '#10B981', subcategories: [] }],
      transactions: [],
      paymentMethods: [],
      accounts: [
        {
          id: 'acc-minha',
          name: 'Minha conta',
          type: 'checking',
          balance: 0,
          color: '#10B981',
          icon: 'account-balance',
          isFavorite: true,
          isActive: true,
          order: 0,
          createdAt: Date.now(),
        },
      ],
    } as unknown as BackupPayloadData;
    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, data));
    const ids = (await db.getAllAsync<{ id: string }>('SELECT id FROM accounts')).map((a) => a.id);
    expect(ids).toEqual(['acc-minha']);
  });
});
