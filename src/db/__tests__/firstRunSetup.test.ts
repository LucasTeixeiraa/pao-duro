/** Primeiro uso guiado: contas, saldos e conta de cada forma de pagamento, num lote só. */
import { bootstrapDatabase } from '../bootstrap';
import { applyFirstRunSetup, needsFirstRun } from '../firstRunSetup';
import { AccountRepository, PaymentMethodRepository, TransactionRepository } from '../repositories';
import { resetDatabaseToDefaults } from '../reset';
import { createTestDatabase, TestDatabase } from './support/sqliteSimulator';

let db: TestDatabase;
beforeEach(async () => {
  db = createTestDatabase();
  await bootstrapDatabase(db);
});
afterEach(() => db.raw.close());

const accountsByName = async () =>
  Object.fromEntries((await AccountRepository.getAll(db)).map((a) => [a.name, a.balance]));

describe('needsFirstRun', () => {
  it('só num app vazio, e uma vez; "Apagar tudo" volta a mostrar', async () => {
    expect(await needsFirstRun(db)).toBe(true);
    await applyFirstRunSetup(db, { accounts: [], paymentAccounts: {} });
    expect(await needsFirstRun(db)).toBe(false);
    await resetDatabaseToDefaults(db);
    expect(await needsFirstRun(db)).toBe(true);
  });

  it('quem atualiza com dados nunca vê o primeiro uso', async () => {
    const category = await db.getFirstAsync<{ id: string }>(
      "SELECT id FROM categories WHERE classification = 'despesa_variavel' LIMIT 1"
    );
    await TransactionRepository.insert(db, {
      title: 'Pão', amount: 5, date: '2026-12-01T10:00', classification: 'despesa_variavel',
      categoryId: category!.id, categoryName: 'x', categoryIcon: 'x', categoryColor: '#111',
    });
    expect(await needsFirstRun(db)).toBe(false);
  });
});

describe('applyFirstRunSetup', () => {
  it('renomeia, informa saldo, cria conta nova e tira as que a pessoa não usa', async () => {
    const [main, savings, voucher, cash] = await AccountRepository.getAll(db);
    const methods = await PaymentMethodRepository.getAll(db);
    const pix = methods.find((m) => m.name === 'PIX')!;
    const debit = methods.find((m) => m.name === 'Cartão de Débito')!;
    const voucherMethod = methods.find((m) => m.accountId === voucher.id)!;

    await applyFirstRunSetup(db, {
      accounts: [
        { key: 'a', id: main.id, name: 'Banco Azul', used: true, balanceCents: 125050 },
        { key: 'b', id: savings.id, name: savings.name, used: true, balanceCents: 0 },
        { key: 'c', id: voucher.id, name: voucher.name, used: false, balanceCents: 0 },
        { key: 'd', id: cash.id, name: cash.name, used: true, balanceCents: -1000 },
        { key: 'e', name: 'Banco Verde', used: true, balanceCents: 30000 },
      ],
      paymentAccounts: { [pix.id]: 'e', [debit.id]: 'a', [voucherMethod.id]: null },
    });

    expect(await accountsByName()).toEqual({
      'Banco Azul': 1250.5, [savings.name]: 0, [cash.name]: -10, 'Banco Verde': 300,
    });
    const after = await PaymentMethodRepository.getAll(db);
    const green = (await AccountRepository.getAll(db)).find((a) => a.name === 'Banco Verde')!;
    expect(after.find((m) => m.id === pix.id)?.accountId).toBe(green.id);
    expect(after.find((m) => m.id === debit.id)?.accountId).toBe(main.id);
    expect(after.find((m) => m.id === voucherMethod.id)?.accountId).toBeUndefined();

    // Saldo inicial é ajuste: não vira receita nem despesa
    const txs = await TransactionRepository.getAll(db);
    expect(txs.map((t) => [t.classification, t.amount]).sort()).toEqual([
      ['ajuste_saldo', -10], ['ajuste_saldo', 1250.5], ['ajuste_saldo', 300],
    ]);
    expect(txs.every((t) => t.title.startsWith('Saldo inicial'))).toBe(true);
  });

  it('forma apontando para uma conta que saiu fica sem conta; nunca apaga conta com lançamento', async () => {
    const [main, , , cash] = await AccountRepository.getAll(db);
    await AccountRepository.adjustBalance(db, cash.id, 20, undefined, true);
    const method = (await PaymentMethodRepository.getAll(db)).find((m) => m.accountId === cash.id)!;
    await applyFirstRunSetup(db, {
      accounts: [
        { key: 'a', id: main.id, name: main.name, used: true, balanceCents: 0 },
        { key: 'd', id: cash.id, name: cash.name, used: false, balanceCents: 0 },
      ],
      paymentAccounts: { [method.id]: 'd' },
    });
    expect((await accountsByName())[cash.name]).toBe(20);
    expect((await PaymentMethodRepository.getAll(db)).find((m) => m.id === method.id)?.accountId).toBe(cash.id);
  });

  it('se algo falha, nada muda', async () => {
    const before = await accountsByName();
    const [main] = await AccountRepository.getAll(db);
    await expect(
      applyFirstRunSetup(db, {
        accounts: [{ key: 'a', id: main.id, name: 'Outro nome', used: true, balanceCents: 500 }],
        paymentAccounts: { inexistente: 'chave-que-nao-existe' },
      })
    ).rejects.toThrow();
    expect(await accountsByName()).toEqual(before);
    expect(await needsFirstRun(db)).toBe(true);
  });
});
