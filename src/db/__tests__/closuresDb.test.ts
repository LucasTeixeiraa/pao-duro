import { computeSettlementPreview, selectOpenItems, SharedItem } from '../../domain/closures';
import { exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from '../backupRestore';
import * as v15 from '../migrations/v15_closures';
import { ClosureRepository } from '../repositories/ClosureRepository';
import { SharedExpenseRepository } from '../repositories/SharedExpenseRepository';
import { TransactionRepository } from '../repositories/TransactionRepository';
import { createBootstrappedDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

let db: TestDatabase;

/** Casal pareado: sem isso o normalizeForWrite descarta a divisão. */
async function pairCouple(target: TestDatabase) {
  for (const [key, value] of [
    ['couple_sync_folder_id', 'folder'],
    ['couple_device_role', 'userA'],
    ['couple_partner_name', 'Lara'],
    ['couple_secret_key', 'k'],
  ]) {
    await target.runAsync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [key, value]);
  }
}

async function addShared(id: string, date: string, amount: number, paidBy: 'me' | 'partner' = 'me') {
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
    // gasto pago pela outra pessoa não sai da minha conta
    accountId: paidBy === 'me' ? 'acc-test' : undefined,
    isShared: true,
    paidBy,
    createdAt: Date.now(),
  });
}

async function openItems(until = '2026-11-24'): Promise<SharedItem[]> {
  const rows = await db.getAllAsync<{
    id: string; date: string; amount: number; paid_by: 'me' | 'partner';
    is_shared: number; settlement_id: string | null; custom_my_weight_pct: number | null;
  }>('SELECT * FROM transactions WHERE is_shared = 1');
  const items = rows.map((r) => ({
    id: r.id, date: r.date, amount: r.amount, paidBy: r.paid_by, isShared: r.is_shared === 1,
    settlementId: r.settlement_id, customMyWeightPct: r.custom_my_weight_pct,
  }));
  return selectOpenItems(items, { mode: 'open_until', until });
}

const balance = async (id: string) =>
  (await db.getFirstAsync<{ balance: number }>('SELECT balance FROM accounts WHERE id = ?', [id]))!.balance;

beforeEach(async () => {
  db = await createBootstrappedDatabase();
  await pairCouple(db);
  await insertCategory(db, 'cat-mercado', 'Mercado', ['Feira']);
  await db.runAsync(
    `INSERT INTO accounts (id, name, type, balance, color, icon, is_active, display_order, created_at)
     VALUES ('acc-test', 'Conta Teste', 'checking', 1000, '#000000', 'card', 1, 99, 0)`
  );
});

describe('migration v15 (closures)', () => {
  it('cria tabela, coluna e índices e é idempotente', async () => {
    await v15.up(db);
    await v15.up(db);
    const cols = (await db.getAllAsync<{ name: string }>('PRAGMA table_info(closures)')).map((c) => c.name);
    expect(cols).toEqual(expect.arrayContaining(['kind', 'scope_mode', 'period_start', 'snapshot_json']));
    const txCols = (await db.getAllAsync<{ name: string }>('PRAGMA table_info(transactions)')).map((c) => c.name);
    expect(txCols).toContain('closure_id');
    const idx = (await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'index'")).map(
      (r) => r.name
    );
    expect(idx).toEqual(expect.arrayContaining(['idx_transactions_shared_open', 'idx_transactions_closure']));
  });

  it('acerto mensal antigo vira lote legacy_month com o mesmo id e os mesmos vínculos', async () => {
    await addShared('t1', '2026-10-05T10:00', 100);
    await addShared('t2', '2026-10-20', 40, 'partner');
    await db.runAsync(
      `INSERT INTO couple_settlements (id, month_key, my_paid_total, partner_paid_total, my_weight_pct,
         partner_weight_pct, net_receiver, net_settlement_amount, status, settled_at, updated_at)
       VALUES ('settlement-2026-10', '2026-10', 100, 40, 50, 50, 'me', 30, 'settled', 1234, 1)`
    );
    await db.runAsync(
      `INSERT INTO couple_settlements (id, month_key, status, updated_at) VALUES ('settlement-2026-11', '2026-11', 'open', 1)`
    );
    await db.runAsync("UPDATE transactions SET settlement_id = 'settlement-2026-10'");

    await v15.up(db);
    await v15.up(db);

    const closures = await ClosureRepository.getAll(db);
    expect(closures).toHaveLength(1);
    expect(closures[0]).toMatchObject({
      id: 'settlement-2026-10',
      kind: 'couple_settlement',
      scopeMode: 'legacy_month',
      periodStart: '2026-10-01',
      periodEnd: '2026-10-31',
      status: 'confirmed',
      itemCount: 2,
      netReceiver: 'me',
      netAmount: 30,
      confirmedAt: 1234,
    });
    expect([...closures[0].snapshot!.itemIds].sort()).toEqual(['t1', 't2']);
    const linked = await db.getAllAsync<{ id: string }>(
      "SELECT id FROM transactions WHERE settlement_id = 'settlement-2026-10'"
    );
    expect(linked).toHaveLength(2);
  });
});

describe('acerto do casal por lote', () => {
  it('confirma: vincula os itens, grava o acerto na conta e não confirma o mesmo lote duas vezes', async () => {
    await addShared('a', '2026-11-02', 100, 'partner');
    await addShared('b', '2026-11-10', 20);
    const items = await openItems();
    const preview = computeSettlementPreview(items, { '2026-11': 50 });
    expect(preview).toMatchObject({ netReceiver: 'partner', netAmount: 40 });

    const before = await balance('acc-test');
    const closure = await ClosureRepository.confirmCoupleSettlement(db, {
      scope: { mode: 'open_until', until: '2026-11-24' },
      preview,
      accountId: 'acc-test',
      date: '2026-11-24T10:00',
    });
    expect(closure).toMatchObject({ scopeMode: 'open_until', itemCount: 2, netReceiver: 'partner', netAmount: 40 });
    expect(await balance('acc-test')).toBeCloseTo(before - 40, 2);
    expect(await openItems()).toHaveLength(0);

    // mesmo lote de novo: a guarda de linhas afetadas desfaz tudo
    await expect(
      ClosureRepository.confirmCoupleSettlement(db, {
        scope: { mode: 'open_until', until: '2026-11-24' },
        preview,
        accountId: 'acc-test',
        date: '2026-11-24T10:00',
      })
    ).rejects.toThrow(/mudaram/);
    expect(await ClosureRepository.getAll(db)).toHaveLength(1);
    expect(await balance('acc-test')).toBeCloseTo(before - 40, 2);
  });

  it('lote com item que entrou em outro acerto no meio do caminho é recusado inteiro', async () => {
    await addShared('a', '2026-11-02', 100);
    await addShared('b', '2026-11-03', 50);
    const preview = computeSettlementPreview(await openItems(), {});
    await db.runAsync("UPDATE transactions SET settlement_id = 'outro' WHERE id = 'b'");
    await expect(
      ClosureRepository.confirmCoupleSettlement(db, {
        scope: { mode: 'open_until', until: '2026-11-24' }, preview, accountId: 'acc-test', date: '2026-11-24',
      })
    ).rejects.toThrow(/mudaram/);
    const a = await db.getFirstAsync<{ settlement_id: string | null }>("SELECT settlement_id FROM transactions WHERE id = 'a'");
    expect(a?.settlement_id).toBeNull();
  });

  it('desfazer: só o mais recente; devolve saldo e libera os itens', async () => {
    await addShared('a', '2026-11-02', 100, 'partner');
    const before = await balance('acc-test');
    const first = await ClosureRepository.confirmCoupleSettlement(db, {
      scope: { mode: 'open_until', until: '2026-11-05' },
      preview: computeSettlementPreview(await openItems('2026-11-05'), {}),
      accountId: 'acc-test', date: '2026-11-05',
    });
    await addShared('b', '2026-11-10', 30, 'partner');
    const second = await ClosureRepository.confirmCoupleSettlement(db, {
      scope: { mode: 'open_until', until: '2026-11-24' },
      preview: computeSettlementPreview(await openItems(), {}),
      accountId: 'acc-test', date: '2026-11-24',
    });

    await expect(ClosureRepository.revert(db, first.id)).rejects.toThrow(/mais recente/);
    await ClosureRepository.revert(db, second.id);
    await ClosureRepository.revert(db, first.id);

    expect(await balance('acc-test')).toBeCloseTo(before, 2);
    expect(await openItems()).toHaveLength(2);
    expect((await ClosureRepository.getAll(db)).map((c) => c.status)).toEqual(['reverted', 'reverted']);
  });

  it('desfazer lote legado reabre o mês antigo', async () => {
    await addShared('t1', '2026-10-05', 100);
    await db.runAsync(
      `INSERT INTO couple_settlements (id, month_key, status, settled_at, updated_at)
       VALUES ('settlement-2026-10', '2026-10', 'settled', 1, 1)`
    );
    await db.runAsync("UPDATE transactions SET settlement_id = 'settlement-2026-10'");
    await v15.backfillLegacyClosures(db);
    await ClosureRepository.revert(db, 'settlement-2026-10');
    const s = await db.getFirstAsync<{ status: string }>("SELECT status FROM couple_settlements WHERE id = 'settlement-2026-10'");
    expect(s?.status).toBe('open');
    expect(await openItems()).toHaveLength(1);
  });
});

describe('trava de edição no repositório', () => {
  beforeEach(async () => {
    await addShared('a', '2026-11-02', 100);
    await ClosureRepository.confirmCoupleSettlement(db, {
      scope: { mode: 'open_until', until: '2026-11-24' },
      preview: computeSettlementPreview(await openItems(), {}),
      accountId: 'acc-test', date: '2026-11-24',
    });
  });

  it('cosmético passa; valor e exclusão são recusados', async () => {
    const tx = (await TransactionRepository.getById(db, 'a'))!;
    await expect(TransactionRepository.update(db, { ...tx, title: 'Feira grande' })).resolves.toMatchObject({
      title: 'Feira grande',
      settlementId: tx.settlementId,
    });
    await expect(TransactionRepository.update(db, { ...tx, amount: 90 })).rejects.toThrow(/desfaça o acerto/);
    await expect(TransactionRepository.delete(db, 'a')).rejects.toThrow(/desfaça o acerto/);
  });
});

describe('fechamento do mês', () => {
  it('marca closure_id nos lançamentos do período e desfaz', async () => {
    await addShared('a', '2026-11-02', 100);
    await addShared('b', '2026-12-01', 10);
    const closure = await ClosureRepository.confirmMonthClose(db, {
      monthKey: '2026-11',
      summary: { monthKey: '2026-11', income: 0, expense: 110, result: -110, savedPct: 0 },
    });
    expect(closure).toMatchObject({ kind: 'month_close', periodStart: '2026-11-01', periodEnd: '2026-11-30', itemCount: 1 });
    await expect(
      ClosureRepository.confirmMonthClose(db, {
        monthKey: '2026-11',
        summary: { monthKey: '2026-11', income: 0, expense: 0, result: 0, savedPct: 0 },
      })
    ).rejects.toThrow(/já foi fechado/);
    // fechamento só avisa: editar valor continua permitido
    const tx = (await TransactionRepository.getById(db, 'a'))!;
    expect(tx.closureId).toBe(closure.id);
    await expect(TransactionRepository.update(db, { ...tx, amount: 90 })).resolves.toBeTruthy();

    await ClosureRepository.revert(db, closure.id);
    const linked = await db.getAllAsync('SELECT id FROM transactions WHERE closure_id IS NOT NULL');
    expect(linked).toHaveLength(0);
  });
});

describe('backup', () => {
  it('exporta e restaura lotes e closure_id', async () => {
    await addShared('a', '2026-11-02', 100);
    await ClosureRepository.confirmCoupleSettlement(db, {
      scope: { mode: 'open_until', until: '2026-11-24' },
      preview: computeSettlementPreview(await openItems(), {}),
      accountId: 'acc-test', date: '2026-11-24',
    });
    await ClosureRepository.confirmMonthClose(db, {
      monthKey: '2026-11',
      summary: { monthKey: '2026-11', income: 0, expense: 100, result: -100, savedPct: 0 },
    });
    const data = JSON.parse(await exportDatabaseToBackupJSON(db));
    expect(data.closures).toHaveLength(2);

    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, data));
    const restored = await ClosureRepository.getAll(db);
    expect(restored.map((c) => c.kind).sort()).toEqual(['couple_settlement', 'month_close']);
    const tx = await TransactionRepository.getById(db, 'a');
    expect(tx?.settlementId).toBe(restored.find((c) => c.kind === 'couple_settlement')!.id);
    expect(tx?.closureId).toBe(restored.find((c) => c.kind === 'month_close')!.id);
  });

  it('backup antigo (sem lotes) gera os lotes legados ao restaurar', async () => {
    await addShared('t1', '2026-10-05', 100);
    await db.runAsync(
      `INSERT INTO couple_settlements (id, month_key, status, settled_at, updated_at)
       VALUES ('settlement-2026-10', '2026-10', 'settled', 1, 1)`
    );
    await db.runAsync("UPDATE transactions SET settlement_id = 'settlement-2026-10'");
    const data = JSON.parse(await exportDatabaseToBackupJSON(db));
    delete data.closures;
    await db.runAsync('DELETE FROM closures');

    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, data));
    const closures = await ClosureRepository.getAll(db);
    expect(closures).toHaveLength(1);
    expect(closures[0]).toMatchObject({ id: 'settlement-2026-10', scopeMode: 'legacy_month', itemCount: 1 });
  });
});

describe('sincronização E2EE', () => {
  it('espelha o lote da outra pessoa e registra divergência quando dois lotes pegam o mesmo item', async () => {
    await addShared('a', '2026-11-02', 100);
    await addShared('b', '2026-11-03', 60, 'partner');
    const remoteItem = {
      id: 'remote-1', scopeMode: 'open_until' as const, periodStart: '2026-11-02', periodEnd: '2026-11-03',
      status: 'confirmed' as const, itemIds: ['a', 'b'], myPaid: 60, partnerPaid: 100,
      netReceiver: 'partner' as const, netAmount: 20, createdAt: 10, confirmedAt: 10,
    };
    await db.withTransactionAsync(async () => {
      await ClosureRepository.mergeFromPartnerWithinTransaction(db, [remoteItem]);
    });
    const [mirror] = await ClosureRepository.getAll(db);
    expect(mirror).toMatchObject({ id: 'remote-1', netReceiver: 'me', myPaid: 100, partnerPaid: 60, accountId: null });
    expect(await openItems()).toHaveLength(0);

    // a outra pessoa desfez: o espelho é desfeito e os itens voltam
    await db.withTransactionAsync(async () => {
      await ClosureRepository.mergeFromPartnerWithinTransaction(db, [{ ...remoteItem, status: 'reverted' }]);
    });
    expect(await openItems()).toHaveLength(2);

    // conflito: lote meu confirmado antes de um novo lote dela com os mesmos itens
    await ClosureRepository.confirmCoupleSettlement(db, {
      scope: { mode: 'open_until', until: '2026-11-24' },
      preview: computeSettlementPreview(await openItems(), {}),
      accountId: 'acc-test', date: '2026-11-24',
    });
    await db.withTransactionAsync(async () => {
      await ClosureRepository.mergeFromPartnerWithinTransaction(db, [
        { ...remoteItem, status: 'reverted' },
        { ...remoteItem, id: 'remote-2', createdAt: Date.now() + 1000, confirmedAt: Date.now() + 1000 },
      ]);
    });
    const divergences = await ClosureRepository.getDivergences(db);
    expect(divergences).toEqual([expect.objectContaining({ remoteId: 'remote-2', winner: 'local' })]);
    expect((await ClosureRepository.getAll(db)).some((c) => c.id === 'remote-2')).toBe(false);
  });
});

describe('registrar meu lado (lote da outra pessoa)', () => {
  const remote = {
    id: 'remote-1', scopeMode: 'open_until' as const, periodStart: '2026-11-02', periodEnd: '2026-11-03',
    status: 'confirmed' as const, itemIds: ['a'], myPaid: 0, partnerPaid: 100,
    netReceiver: 'partner' as const, netAmount: 50, createdAt: 10, confirmedAt: 10,
  };

  it('lança a transferência uma vez só e some quando a outra pessoa desfaz', async () => {
    await addShared('a', '2026-11-02', 100);
    await db.withTransactionAsync(async () => {
      await ClosureRepository.mergeFromPartnerWithinTransaction(db, [remote]);
    });
    const before = await balance('acc-test');

    // lá a outra pessoa paga → aqui eu recebo
    const mirror = await ClosureRepository.registerMySide(db, 'remote-1', { accountId: 'acc-test', date: '2026-11-24' });
    expect(mirror.transferTransactionId).toBeTruthy();
    expect(mirror.accountId).toBe('acc-test');
    expect(await balance('acc-test')).toBeCloseTo(before + 50, 2);
    await expect(
      ClosureRepository.registerMySide(db, 'remote-1', { accountId: 'acc-test', date: '2026-11-24' })
    ).rejects.toThrow(/já foi registrado/);
    // o lançamento do acerto não sai pelo Extrato
    await expect(TransactionRepository.delete(db, mirror.transferTransactionId!)).rejects.toThrow(/acerto/);

    await db.withTransactionAsync(async () => {
      await ClosureRepository.mergeFromPartnerWithinTransaction(db, [{ ...remote, status: 'reverted' }]);
    });
    expect(await balance('acc-test')).toBeCloseTo(before, 2);
    expect(await TransactionRepository.getById(db, mirror.transferTransactionId!)).toBeNull();
  });

  it('desfazer o registro devolve o saldo; lote meu não aceita registro', async () => {
    await addShared('a', '2026-11-02', 100);
    await db.withTransactionAsync(async () => {
      await ClosureRepository.mergeFromPartnerWithinTransaction(db, [remote]);
    });
    const before = await balance('acc-test');
    await ClosureRepository.registerMySide(db, 'remote-1', { accountId: 'acc-test', date: '2026-11-24' });
    await ClosureRepository.unregisterMySide(db, 'remote-1');
    expect(await balance('acc-test')).toBeCloseTo(before, 2);
    expect((await ClosureRepository.getById(db, 'remote-1'))?.transferTransactionId).toBeNull();

    await addShared('b', '2026-11-05', 30);
    const mine = await ClosureRepository.confirmCoupleSettlement(db, {
      scope: { mode: 'open_until', until: '2026-11-24' },
      preview: computeSettlementPreview(await openItems(), {}),
      accountId: 'acc-test', date: '2026-11-24',
    });
    await expect(
      ClosureRepository.registerMySide(db, mine.id, { accountId: 'acc-test', date: '2026-11-24' })
    ).rejects.toThrow(/outra pessoa/);
  });

  it('mescla informa quantos espelhos foram desfeitos e quantos tinham lançamento aqui', async () => {
    await addShared('a', '2026-11-02', 100);
    await db.withTransactionAsync(async () => {
      await ClosureRepository.mergeFromPartnerWithinTransaction(db, [remote]);
    });
    await ClosureRepository.registerMySide(db, 'remote-1', { accountId: 'acc-test', date: '2026-11-24' });
    let summary: Awaited<ReturnType<typeof ClosureRepository.mergeFromPartnerWithinTransaction>> | null = null;
    await db.withTransactionAsync(async () => {
      summary = await ClosureRepository.mergeFromPartnerWithinTransaction(db, [{ ...remote, status: 'reverted' }]);
    });
    expect(summary).toEqual({ inserted: 0, reverted: 1, revertedWithTransfer: 1, divergences: 0 });
  });
});

describe('acerto do mês aberto', () => {
  it('duas telas lendo o mesmo mês novo ao mesmo tempo criam uma linha só', async () => {
    const [a, b] = await Promise.all([
      SharedExpenseRepository.getSettlementByMonth(db, '2026-12'),
      SharedExpenseRepository.getSettlementByMonth(db, '2026-12'),
    ]);
    expect(b).toEqual({ ...a, updatedAt: b.updatedAt });
    expect(await db.getAllAsync('SELECT id FROM couple_settlements')).toEqual([{ id: 'settlement-2026-12' }]);
  });
});
