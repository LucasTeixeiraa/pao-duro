/**
 * #14: o histórico do acerto mensal antigo (lote legacy_month) mostrava um líquido
 * diferente do lançamento do acerto. O lançamento usa o percentual de cada gasto
 * (getSharedSummary); o lote copiava couple_settlements.net_settlement_amount,
 * calculado só com o peso da renda do mês.
 */
import * as v15 from '../migrations/v15_closures';
import * as v16 from '../migrations/v16_legacy_settlement_net';
import { ClosureRepository } from '../repositories/ClosureRepository';
import { SharedExpenseRepository } from '../repositories/SharedExpenseRepository';
import { TransactionRepository } from '../repositories/TransactionRepository';
import { createBootstrappedDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

let db: TestDatabase;

async function pairCouple(target: TestDatabase) {
  for (const [key, value] of [
    ['couple_sync_folder_id', 'folder'],
    ['couple_device_role', 'userA'],
    ['couple_partner_name', 'Bia'],
    ['couple_secret_key', 'k'],
  ]) {
    await target.runAsync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [key, value]);
  }
}

async function addShared(
  id: string,
  date: string,
  amount: number,
  paidBy: 'me' | 'partner',
  customMyWeightPct?: number
) {
  await TransactionRepository.insert(db, {
    id,
    title: `Despesa ${id}`,
    amount,
    date,
    classification: 'despesa_variavel',
    categoryId: 'cat-mercado',
    categoryName: 'Mercado',
    categoryIcon: 'cart',
    categoryColor: '#10B981',
    accountId: paidBy === 'me' ? 'acc-test' : undefined,
    isShared: true,
    paidBy,
    customMyWeightPct,
    createdAt: Date.now(),
  });
}

const settlementRow = async (id: string) =>
  (await db.getFirstAsync<{ net_receiver: string; net_settlement_amount: number; my_paid_total: number }>(
    'SELECT net_receiver, net_settlement_amount, my_paid_total FROM couple_settlements WHERE id = ?',
    [id]
  ))!;

beforeEach(async () => {
  db = await createBootstrappedDatabase();
  await pairCouple(db);
  await insertCategory(db, 'cat-mercado', 'Mercado');
  await db.runAsync(
    `INSERT INTO accounts (id, name, type, balance, color, icon, is_active, display_order, created_at)
     VALUES ('acc-test', 'Conta Teste', 'checking', 1000, '#000000', 'card', 1, 99, 0)`
  );
  // Gastos de out/2026: peso da renda 50/50, mas o primeiro tem 30% meu.
  // Pelo gasto: minha cota = 30 + 20 = 50, paguei 100 → recebo 50.
  // Só pela renda: cota = 70 → recebo 30 (o valor errado que ia para o histórico).
  await addShared('t1', '2026-10-05T10:00', 100, 'me', 30);
  await addShared('t2', '2026-10-20T10:00', 40, 'partner');
});

describe('settleMonth (acerto mensal antigo)', () => {
  it('o lote do histórico tem o mesmo líquido do lançamento do acerto', async () => {
    const { transaction } = await SharedExpenseRepository.settleMonth(db, '2026-10', 'acc-test');
    expect(transaction?.amount).toBe(50);

    const [closure] = await ClosureRepository.getAll(db);
    expect(closure).toMatchObject({ scopeMode: 'legacy_month', netReceiver: 'me', netAmount: 50, itemCount: 2 });

    const row = await settlementRow('settlement-2026-10');
    expect(row).toMatchObject({ net_receiver: 'me', net_settlement_amount: 50, my_paid_total: 100 });
  });
});

/** Simula o estado gravado pela versão anterior: linha com o líquido só pela renda. */
async function legacyWrongState() {
  const { transaction } = await SharedExpenseRepository.settleMonth(db, '2026-10', 'acc-test');
  await db.runAsync(
    "UPDATE couple_settlements SET net_receiver = 'me', net_settlement_amount = 30 WHERE id = 'settlement-2026-10'"
  );
  await db.runAsync("UPDATE closures SET net_receiver = 'me', net_amount = 30 WHERE id = 'settlement-2026-10'");
  return transaction!;
}

describe('migration v16 (reparo do líquido dos acertos antigos)', () => {
  it('repara o lote e a linha antiga a partir do lançamento do acerto e é idempotente', async () => {
    await legacyWrongState();
    await v16.up(db);
    await v16.up(db);

    const [closure] = await ClosureRepository.getAll(db);
    expect(closure).toMatchObject({ netReceiver: 'me', netAmount: 50 });
    expect(await settlementRow('settlement-2026-10')).toMatchObject({ net_receiver: 'me', net_settlement_amount: 50 });
  });

  it('acerto pago para a outra pessoa: o sentido vem da conta de origem', async () => {
    await db.runAsync('DELETE FROM transactions');
    await addShared('p1', '2026-10-05T10:00', 10, 'me');
    await addShared('p2', '2026-10-06T10:00', 90, 'partner', 20);
    // cota minha = 5 + 18 = 23, paguei 10 → pago 13 para a Bia
    const { transaction } = await SharedExpenseRepository.settleMonth(db, '2026-10', 'acc-test');
    expect(transaction?.amount).toBe(13);
    await db.runAsync("UPDATE closures SET net_receiver = 'me', net_amount = 5 WHERE id = 'settlement-2026-10'");

    await v16.up(db);
    const [closure] = await ClosureRepository.getAll(db);
    expect(closure).toMatchObject({ netReceiver: 'partner', netAmount: 13 });
  });

  it('não mexe em lote sem lançamento de acerto nem em lote desfeito', async () => {
    await legacyWrongState();
    await db.runAsync("UPDATE closures SET transfer_transaction_id = NULL WHERE id = 'settlement-2026-10'");
    await v16.up(db);
    expect((await ClosureRepository.getAll(db))[0].netAmount).toBe(30);

    await db.runAsync(
      "UPDATE closures SET transfer_transaction_id = (SELECT settlement_transaction_id FROM couple_settlements), status = 'reverted'"
    );
    await v16.up(db);
    expect((await ClosureRepository.getAll(db))[0].netAmount).toBe(30);
  });

  it('o backfill da v15 (e da restauração) já usa o lançamento do acerto', async () => {
    await legacyWrongState();
    await db.runAsync('DELETE FROM closures');
    await v15.up(db);
    const [closure] = await ClosureRepository.getAll(db);
    expect(closure).toMatchObject({ netReceiver: 'me', netAmount: 50 });
  });
});
