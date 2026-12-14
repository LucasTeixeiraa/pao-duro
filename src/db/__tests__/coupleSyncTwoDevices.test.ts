/**
 * Sync do casal com dois aparelhos independentes (skill two-device-sync-tdd).
 * A e B são bancos separados; o "Drive" é um Map e o envelope passa pelo AES-GCM de verdade.
 */
import { computeSettlementPreview, selectOpenItems, SharedItem } from '../../domain/closures';
import { CoupleSyncPayload, CoupleSyncService } from '../../services/coupleSyncService';
import { exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from '../backupRestore';
import * as v17 from '../migrations/v17_couple_sync_v4';
import { ClosureRepository } from '../repositories/ClosureRepository';
import { SharedExpenseRepository } from '../repositories/SharedExpenseRepository';
import { TransactionRepository } from '../repositories/TransactionRepository';
import { createBootstrappedDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

type Drive = Map<string, string>;

async function setSetting(db: TestDatabase, key: string, value: string) {
  await db.runAsync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [key, value]);
}
const getSetting = async (db: TestDatabase, key: string) =>
  (await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [key]))?.value ?? null;

async function pair(db: TestDatabase, role: 'userA' | 'userB', key: string) {
  for (const [k, v] of [
    ['couple_sync_folder_id', 'folder'],
    ['couple_device_role', role],
    ['couple_partner_name', role === 'userA' ? 'B' : 'A'],
    ['couple_secret_key', key],
    ['pending_couple_sync', '1'],
  ]) {
    await setSetting(db, k, v);
  }
}

function useFakeDrive(drive: Drive) {
  jest.spyOn(CoupleSyncService, 'uploadEncryptedFile').mockImplementation(async (_t, _f, name, json) => {
    drive.set(name, json);
  });
  jest.spyOn(CoupleSyncService, 'downloadEncryptedFile').mockImplementation(
    async (_t, _f, name) => drive.get(name) ?? null
  );
}

let A: TestDatabase;
let B: TestDatabase;
let drive: Drive;
let key: string;

beforeEach(async () => {
  A = await createBootstrappedDatabase();
  B = await createBootstrappedDatabase();
  key = CoupleSyncService.generateSecretKey();
  await pair(A, 'userA', key);
  await pair(B, 'userB', key);
  for (const db of [A, B]) {
    await db.runAsync(
      `INSERT INTO accounts (id, name, type, balance, color, icon, is_active, display_order, created_at)
       VALUES ('acc-test', 'Conta Teste', 'checking', 1000, '#000000', 'card', 1, 99, 0)`
    );
    await insertCategory(db, 'cat-mercado', 'Mercado', ['Feira']);
    // Conta padrão da categoria: o merge nunca pode debitá-la sozinho
    await db.runAsync("UPDATE categories SET account_id = 'acc-test' WHERE id = 'cat-mercado'");
  }
  drive = new Map();
  useFakeDrive(drive);
});

afterEach(() => jest.restoreAllMocks());

async function syncRound() {
  await CoupleSyncService.syncNow(A, 'token');
  await CoupleSyncService.syncNow(B, 'token');
  await CoupleSyncService.syncNow(A, 'token');
}

async function addShared(
  db: TestDatabase,
  id: string,
  opts: Partial<{
    amount: number;
    date: string;
    paidBy: 'me' | 'partner';
    classification: 'despesa_variavel' | 'despesa_fixa';
    customMyWeightPct: number;
  }> = {}
) {
  const paidBy = opts.paidBy ?? 'me';
  await TransactionRepository.insert(db, {
    id,
    title: `Despesa ${id}`,
    amount: opts.amount ?? 100,
    date: opts.date ?? '2026-11-10',
    classification: opts.classification ?? 'despesa_variavel',
    categoryId: 'cat-mercado',
    categoryName: 'Mercado',
    categoryIcon: 'cart',
    categoryColor: '#10B981',
    accountId: paidBy === 'me' ? 'acc-test' : undefined,
    isShared: true,
    paidBy,
    customMyWeightPct: opts.customMyWeightPct,
    createdAt: Date.now(),
  });
}

type Row = {
  id: string;
  title: string;
  amount: number;
  date: string;
  classification: string;
  paid_by: 'me' | 'partner';
  account_id: string | null;
  is_shared: number;
  settlement_id: string | null;
  custom_my_weight_pct: number | null;
  custom_partner_weight_pct: number | null;
};
const row = (db: TestDatabase, id: string) =>
  db.getFirstAsync<Row>('SELECT * FROM transactions WHERE id = ?', [id]);
const count = async (db: TestDatabase, id: string) =>
  (await db.getFirstAsync<{ n: number }>('SELECT count(*) AS n FROM transactions WHERE id = ?', [id]))!.n;
const balance = async (db: TestDatabase) =>
  (await db.getFirstAsync<{ balance: number }>("SELECT balance FROM accounts WHERE id = 'acc-test'"))!.balance;

async function edit(db: TestDatabase, id: string, patch: { amount?: number; title?: string; date?: string }) {
  const current = (await TransactionRepository.getById(db, id))!;
  await TransactionRepository.update(db, { ...current, ...patch });
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

async function sharedItems(db: TestDatabase): Promise<SharedItem[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM transactions WHERE is_shared = 1');
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    amount: r.amount,
    paidBy: r.paid_by,
    isShared: true,
    settlementId: r.settlement_id,
    customMyWeightPct: r.custom_my_weight_pct,
  }));
}

describe('1. propagação sem duplicar nem ressuscitar', () => {
  it('inserção A → B aparece uma vez e não duplica em novas rodadas', async () => {
    await addShared(A, 'tx-a1');
    await syncRound();
    await syncRound();
    expect(await count(B, 'tx-a1')).toBe(1);
    expect(await count(A, 'tx-a1')).toBe(1);
  });

  it('inserção B → A também chega uma vez', async () => {
    await addShared(B, 'tx-b1', { amount: 42 });
    await syncRound();
    await syncRound();
    expect(await count(A, 'tx-b1')).toBe(1);
    expect((await row(A, 'tx-b1'))!.amount).toBe(42);
  });

  it('edição em A (valor, título, data) chega a B', async () => {
    await addShared(A, 'tx-e1');
    await syncRound();
    await tick();
    await edit(A, 'tx-e1', { amount: 250, title: 'Feira grande', date: '2026-11-12' });
    await syncRound();
    const b = (await row(B, 'tx-e1'))!;
    expect(b).toMatchObject({ amount: 250, title: 'Feira grande' });
    expect(b.date.slice(0, 10)).toBe('2026-11-12');
  });

  it('edições nos dois lados: vence o updated_at mais recente e o perdedor não volta', async () => {
    await addShared(A, 'tx-e2');
    await syncRound();
    await tick();
    await edit(A, 'tx-e2', { amount: 111 });
    await tick();
    await edit(B, 'tx-e2', { amount: 222 });
    await syncRound();
    await syncRound();
    expect((await row(A, 'tx-e2'))!.amount).toBe(222);
    expect((await row(B, 'tx-e2'))!.amount).toBe(222);
  });

  it('exclusão em A leva tombstone, B remove e o item não ressuscita', async () => {
    await addShared(A, 'tx-d1');
    await syncRound();
    expect(await count(B, 'tx-d1')).toBe(1);
    await TransactionRepository.delete(A, 'tx-d1');
    await syncRound();
    await syncRound();
    expect(await count(B, 'tx-d1')).toBe(0);
    expect(await count(A, 'tx-d1')).toBe(0);
  });

  it('item travado por acerto confirmado: edição e exclusão remotas viram conflito, sem alterar o lote', async () => {
    await addShared(A, 'tx-l1', { amount: 100 });
    await syncRound();
    // B confirma o acerto antes de A ficar sabendo
    const items = selectOpenItems(await sharedItems(B), { mode: 'open_until', until: '2026-11-10' });
    const preview = computeSettlementPreview(items, { '2026-11': 50 });
    await ClosureRepository.confirmCoupleSettlement(B, {
      scope: { mode: 'open_until', until: '2026-11-10' },
      preview,
      accountId: 'acc-test',
      date: '2026-11-10T10:00',
    });
    await tick();
    await edit(A, 'tx-l1', { amount: 999 });
    await CoupleSyncService.syncNow(A, 'token');
    const result = await CoupleSyncService.syncNow(B, 'token');
    expect(result.conflicts).toBeGreaterThanOrEqual(1);
    const locked = (await row(B, 'tx-l1'))!;
    expect(locked.amount).toBe(100);
    expect(locked.settlement_id).not.toBeNull();

    await TransactionRepository.delete(A, 'tx-l1').catch(() => undefined);
    await CoupleSyncService.syncNow(A, 'token');
    await CoupleSyncService.syncNow(B, 'token');
    expect(await count(B, 'tx-l1')).toBe(1);
  });
});

describe('2. fidelidade dos campos', () => {
  it('pesos customizados chegam espelhados e o líquido é o mesmo com sinal invertido', async () => {
    await addShared(A, 'tx-w1', { amount: 100, customMyWeightPct: 70 });
    await syncRound();
    const b = (await row(B, 'tx-w1'))!;
    expect(b.custom_my_weight_pct).toBe(30);
    expect(b.custom_partner_weight_pct).toBe(70);
    const pa = computeSettlementPreview(await sharedItems(A), {});
    const pb = computeSettlementPreview(await sharedItems(B), {});
    expect(pa.netAmount).toBe(pb.netAmount);
    expect(pa.netReceiver).toBe('me');
    expect(pb.netReceiver).toBe('partner');
  });

  it('despesa_fixa continua despesa_fixa do outro lado', async () => {
    await addShared(A, 'tx-f1', { classification: 'despesa_fixa' });
    await syncRound();
    expect((await row(B, 'tx-f1'))!.classification).toBe('despesa_fixa');
  });

  it("paidBy espelhado e o merge nunca debita a conta padrão da categoria", async () => {
    await addShared(A, 'tx-p1', { paidBy: 'partner', amount: 80 }); // B pagou
    await addShared(A, 'tx-p2', { paidBy: 'me', amount: 30 }); // A pagou
    const before = await balance(B);
    await syncRound();
    await syncRound();
    const p1 = (await row(B, 'tx-p1'))!;
    const p2 = (await row(B, 'tx-p2'))!;
    expect(p1.paid_by).toBe('me');
    expect(p2.paid_by).toBe('partner');
    expect(p1.account_id).toBeNull();
    expect(p2.account_id).toBeNull();
    expect(await balance(B)).toBe(before);
  });

  it('renda do parceiro chega a mês quitado e a mês que ainda não existe do outro lado', async () => {
    await SharedExpenseRepository.updateSettlementWeights(A, '2026-10', { myOverrideIncome: 5000 });
    await SharedExpenseRepository.updateSettlementWeights(A, '2026-09', { myOverrideIncome: 4000 });
    await SharedExpenseRepository.getSettlementByMonth(B, '2026-10');
    await B.runAsync("UPDATE couple_settlements SET status = 'settled' WHERE month_key = '2026-10'");
    await syncRound();
    const income = async (month: string) =>
      (await B.getFirstAsync<{ partner_income: number }>(
        'SELECT partner_income FROM couple_settlements WHERE month_key = ?',
        [month]
      ))?.partner_income;
    expect(await income('2026-10')).toBe(5000);
    expect(await income('2026-09')).toBe(4000);
  });

  it('nenhuma rodada altera saldo além do que o próprio aparelho lançou', async () => {
    await addShared(A, 'tx-s1', { amount: 50 });
    await addShared(B, 'tx-s2', { amount: 20 });
    const [a0, b0] = [await balance(A), await balance(B)];
    await syncRound();
    await tick();
    await edit(A, 'tx-s1', { amount: 70 });
    await syncRound();
    await TransactionRepository.delete(A, 'tx-s1');
    await syncRound();
    expect(await balance(A)).toBe(a0 + 50); // estorno da própria exclusão
    expect(await balance(B)).toBe(b0);
  });

  it('lê pacote v3 de um parceiro com APK antigo sem duplicar', async () => {
    const v3: CoupleSyncPayload = {
      version: 3,
      senderRole: 'userA',
      senderName: 'A',
      exportedAt: Date.now(),
      months: [],
      sharedTransactions: [
        {
          id: 'tx-v3',
          title: 'Antigo',
          amount: 60,
          date: '2026-11-05T12:00',
          classification: 'despesa_variavel',
          categoryName: 'Mercado',
          categoryColor: '#10B981',
          categoryIcon: 'cart',
          paidBy: 'me',
          createdAt: 1000,
        },
      ],
    };
    drive.set('couple_sync_userA.enc', JSON.stringify(await CoupleSyncService.encryptPayload(v3, key)));
    await CoupleSyncService.syncNow(B, 'token');
    await CoupleSyncService.syncNow(B, 'token');
    expect(await count(B, 'tx-v3')).toBe(1);
    expect((await row(B, 'tx-v3'))!.paid_by).toBe('partner');
  });
});

describe('3. falha real × parceiro ainda não enviou', () => {
  it('arquivo do parceiro inexistente é sucesso', async () => {
    const result = await CoupleSyncService.syncNow(A, 'token');
    expect(result.mergedCount).toBe(0);
    expect(await getSetting(A, 'pending_couple_sync')).toBe('0');
    expect(await getSetting(A, 'last_couple_sync_date')).not.toBeNull();
  });

  it('erro de rede no download rejeita e mantém a pendência', async () => {
    (CoupleSyncService.downloadEncryptedFile as jest.Mock).mockRejectedValue(new Error('Network request failed'));
    await expect(CoupleSyncService.syncNow(A, 'token')).rejects.toThrow();
    expect(await getSetting(A, 'pending_couple_sync')).toBe('1');
    expect(await getSetting(A, 'last_couple_sync_date')).toBeNull();
  });

  it('erro no upload rejeita e mantém a pendência', async () => {
    (CoupleSyncService.uploadEncryptedFile as jest.Mock).mockRejectedValue(new Error('HTTP 500'));
    await expect(CoupleSyncService.syncNow(A, 'token')).rejects.toThrow();
    expect(await getSetting(A, 'pending_couple_sync')).toBe('1');
    expect(await getSetting(A, 'last_couple_sync_date')).toBeNull();
  });

  it('JSON corrompido rejeita e mantém a pendência', async () => {
    drive.set('couple_sync_userB.enc', '{isso não é json');
    await expect(CoupleSyncService.syncNow(A, 'token')).rejects.toThrow();
    expect(await getSetting(A, 'pending_couple_sync')).toBe('1');
  });

  it('chave errada rejeita e não grava nada', async () => {
    await setSetting(B, 'couple_secret_key', CoupleSyncService.generateSecretKey());
    await addShared(A, 'tx-k1');
    await CoupleSyncService.syncNow(A, 'token');
    await expect(CoupleSyncService.syncNow(B, 'token')).rejects.toThrow(/chave/i);
    expect(await count(B, 'tx-k1')).toBe(0);
    expect(await getSetting(B, 'pending_couple_sync')).toBe('1');
    expect(await getSetting(B, 'last_couple_sync_date')).toBeNull();
  });

  it('falha no meio do merge não aplica nada pela metade', async () => {
    await addShared(A, 'tx-m1');
    await CoupleSyncService.syncNow(A, 'token');
    jest.spyOn(ClosureRepository, 'mergeFromPartnerWithinTransaction').mockRejectedValue(new Error('boom'));
    await expect(CoupleSyncService.syncNow(B, 'token')).rejects.toThrow();
    expect(await count(B, 'tx-m1')).toBe(0);
    expect(await getSetting(B, 'pending_couple_sync')).toBe('1');
  });
});

describe('4. migração v17 e backup', () => {
  it('v17 é idempotente e as triggers carimbam updated_at e o tombstone', async () => {
    await v17.up(A);
    await v17.up(A);
    await addShared(A, 'tx-t1');
    const created = (await A.getFirstAsync<{ created_at: number; updated_at: number | null }>(
      "SELECT created_at, updated_at FROM transactions WHERE id = 'tx-t1'"
    ))!;
    expect(created.updated_at).toBeNull();
    await edit(A, 'tx-t1', { title: 'Novo título' });
    const touched = (await A.getFirstAsync<{ updated_at: number }>(
      "SELECT updated_at FROM transactions WHERE id = 'tx-t1'"
    ))!;
    expect(touched.updated_at).toBeGreaterThan(created.created_at);
    await TransactionRepository.delete(A, 'tx-t1');
    expect(await A.getFirstAsync("SELECT id FROM sync_tombstones WHERE id = 'tx-t1'")).not.toBeNull();
  });

  it('restaurar backup não deixa tombstones (o próximo sync não apaga os dados do parceiro)', async () => {
    await addShared(A, 'tx-r1');
    await syncRound();
    // Backup antigo: não tem o gasto que B lançou depois
    const data = JSON.parse(await exportDatabaseToBackupJSON(A));
    expect(JSON.stringify(data)).not.toContain('sync_tombstones');
    await addShared(B, 'tx-r3');
    await syncRound();
    expect(await count(A, 'tx-r3')).toBe(1);
    await A.withTransactionAsync(() => replaceDatabaseDataFromBackup(A, data));
    expect((await A.getFirstAsync<{ n: number }>('SELECT count(*) AS n FROM sync_tombstones'))!.n).toBe(0);
    await syncRound();
    expect(await count(B, 'tx-r3')).toBe(1); // B não perde o que lançou
    expect(await count(A, 'tx-r3')).toBe(1); // e A recebe de volta pelo sync
    expect(await count(A, 'tx-r1')).toBe(1);
  });

  it('backup entre aparelhos preserva pesos, tipo e paidBy', async () => {
    await addShared(A, 'tx-r2', { classification: 'despesa_fixa', customMyWeightPct: 70, paidBy: 'partner' });
    const data = JSON.parse(await exportDatabaseToBackupJSON(A));
    expect(JSON.stringify(data)).not.toContain('couple_secret_key');
    await B.withTransactionAsync(() => replaceDatabaseDataFromBackup(B, data));
    expect(await row(B, 'tx-r2')).toMatchObject({
      classification: 'despesa_fixa',
      custom_my_weight_pct: 70,
      paid_by: 'partner',
    });
    expect(await getSetting(B, 'couple_device_role')).toBe('userB');
  });
});

describe('download no Google Drive distingue "não existe" de erro', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });
  const respond = (...responses: Partial<Response>[]) => {
    const fn = jest.fn();
    for (const r of responses) fn.mockResolvedValueOnce(r);
    global.fetch = fn as unknown as typeof fetch;
  };

  it('lista vazia devolve null', async () => {
    jest.restoreAllMocks();
    respond({ ok: true, status: 200, json: async () => ({ files: [] }) });
    await expect(CoupleSyncService.downloadEncryptedFile('t', 'f', 'x.enc')).resolves.toBeNull();
  });

  it('busca não-OK lança erro', async () => {
    jest.restoreAllMocks();
    respond({ ok: false, status: 500, text: async () => '' });
    await expect(CoupleSyncService.downloadEncryptedFile('t', 'f', 'x.enc')).rejects.toThrow();
  });

  it('download não-OK lança erro', async () => {
    jest.restoreAllMocks();
    respond(
      { ok: true, status: 200, json: async () => ({ files: [{ id: '1' }] }) },
      { ok: false, status: 403, text: async () => '' }
    );
    await expect(CoupleSyncService.downloadEncryptedFile('t', 'f', 'x.enc')).rejects.toThrow();
  });

  it('upload não-OK lança erro', async () => {
    jest.restoreAllMocks();
    respond(
      { ok: true, status: 200, json: async () => ({ files: [] }) },
      { ok: false, status: 401, text: async () => '' }
    );
    await expect(CoupleSyncService.uploadEncryptedFile('t', 'f', 'x.enc', '{}')).rejects.toThrow();
  });
});
