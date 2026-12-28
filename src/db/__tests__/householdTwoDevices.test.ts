/**
 * Casal com uma renda só e orçamento da casa, com dois aparelhos independentes
 * (skill two-device-sync-tdd). A tem a renda; B não tem e lança gastos da casa.
 */
import { CoupleSyncPayload, CoupleSyncService } from '../../services/coupleSyncService';
import { exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from '../backupRestore';
import { AppSettingsRepository, SETTING_KEYS } from '../repositories/AppSettingsRepository';
import { HouseBudgetRepository } from '../repositories/HouseBudgetRepository';
import { HouseholdRepository } from '../repositories/HouseholdRepository';
import { SharedExpenseRepository } from '../repositories/SharedExpenseRepository';
import { TransactionRepository } from '../repositories/TransactionRepository';
import { resetDatabaseToDefaults } from '../reset';
import { createBootstrappedDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

let A: TestDatabase;
let B: TestDatabase;
let drive: Map<string, string>;
let key: string;

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
const one = <T>(db: TestDatabase, sql: string, ...args: string[]) => db.raw.prepare(sql).get(...args) as T | undefined;
const balance = (db: TestDatabase, id = 'acc-test') =>
  one<{ balance: number }>(db, 'SELECT balance FROM accounts WHERE id = ?', id)!.balance;
const row = (db: TestDatabase, id: string) =>
  one<{
    amount: number; paid_by: string; account_id: string | null; credit_card_id: string | null;
    house_funding: string | null; custom_my_weight_pct: number | null; settlement_id: string | null;
  }>(db, 'SELECT * FROM transactions WHERE id = ?', id);

async function pair(db: TestDatabase, role: 'userA' | 'userB') {
  await CoupleSyncService.setPairingInfo(db, {
    coupleSecretKey: key, folderId: 'folder', partnerName: role === 'userA' ? 'B' : 'A', deviceRole: role,
  });
}

beforeEach(async () => {
  A = await createBootstrappedDatabase();
  B = await createBootstrappedDatabase();
  key = CoupleSyncService.generateSecretKey();
  await pair(A, 'userA');
  await pair(B, 'userB');
  for (const db of [A, B]) {
    await db.runAsync(
      `INSERT INTO accounts (id, name, type, balance, color, icon, is_active, display_order, created_at)
       VALUES ('acc-test', 'Conta Teste', 'checking', 1000, '#000000', 'card', 1, 99, 0)`
    );
    await insertCategory(db, 'cat-mercado', 'Mercado');
    await db.runAsync("UPDATE categories SET account_id = 'acc-test' WHERE id = 'cat-mercado'");
  }
  drive = new Map();
  jest.spyOn(CoupleSyncService, 'uploadEncryptedFile').mockImplementation(async (_t, _f, name, json) => {
    drive.set(name, json);
  });
  jest.spyOn(CoupleSyncService, 'downloadEncryptedFile').mockImplementation(async (_t, _f, name) => drive.get(name) ?? null);
});
afterEach(() => jest.restoreAllMocks());

const sync = (db: TestDatabase) => CoupleSyncService.syncNow(db, 'token');
async function syncRound() {
  await sync(A);
  await sync(B);
  await sync(A);
}

/** A escolhe "uma renda só" e a conta da casa; B recebe pela sincronização. */
async function startSingleIncome() {
  await HouseholdRepository.setMode(A, 'single_income', 'me');
  await HouseholdRepository.setHouseAccount(A, 'acc-test');
  await syncRound();
}

const spend = (db: TestDatabase, id: string, extra: Record<string, unknown> = {}) =>
  TransactionRepository.insert(db, {
    id, title: `Gasto ${id}`, amount: 100, date: '2026-12-10', classification: 'despesa_variavel',
    categoryId: 'cat-mercado', categoryName: 'Mercado', categoryIcon: 'cart', categoryColor: '#10B981',
    isShared: true, ...extra,
  });
const edit = async (db: TestDatabase, id: string, patch: Record<string, unknown>) => {
  await tick();
  await TransactionRepository.update(db, { ...(await TransactionRepository.getById(db, id))!, ...patch });
};

describe('modo da casa', () => {
  it('chega ao outro aparelho com a renda do lado certo', async () => {
    await startSingleIncome();
    expect(await HouseholdRepository.get(A)).toMatchObject({ mode: 'single_income', earner: 'me', accountId: 'acc-test' });
    // A conta é do aparelho de quem tem a renda: não viaja
    expect(await HouseholdRepository.get(B)).toMatchObject({ mode: 'single_income', earner: 'partner', accountId: null });
  });

  it('a última mudança vence, de qualquer lado', async () => {
    await startSingleIncome();
    await tick();
    await HouseholdRepository.setMode(B, 'split', 'me');
    await syncRound();
    await sync(B);
    expect((await HouseholdRepository.get(A)).mode).toBe('split');
    await tick();
    await HouseholdRepository.setMode(A, 'single_income', 'partner');
    await syncRound();
    expect(await HouseholdRepository.get(B)).toMatchObject({ mode: 'single_income', earner: 'me' });
  });

  it('sem pareamento vale só eu: nada de gasto da casa', async () => {
    await startSingleIncome();
    await CoupleSyncService.unpair(B);
    expect((await HouseholdRepository.get(B)).mode).toBe('split');
    const saved = await spend(B, 'so-meu', { houseFunding: 'house' });
    expect([saved.isShared, saved.houseFunding, saved.accountId]).toEqual([false, undefined, 'acc-test']);
  });

  it('sabe se o app da outra pessoa ainda é antigo', async () => {
    expect(await HouseholdRepository.partnerNeedsUpdate(A)).toBe(false);
    await syncRound();
    expect(await HouseholdRepository.partnerNeedsUpdate(A)).toBe(false);
    await CoupleSyncService.mergePartnerPayload(A, { ...(await CoupleSyncService.buildLocalSyncPayload(B, 'userB')), version: 4 });
    expect(await HouseholdRepository.partnerNeedsUpdate(A)).toBe(true);
  });
});

describe('gasto da casa', () => {
  beforeEach(startSingleIncome);

  it('pago com a conta da casa: sai só da conta de quem tem a renda', async () => {
    const saved = await spend(B, 'g1', { houseFunding: 'house', accountId: 'acc-test' });
    expect([saved.houseFunding, saved.accountId]).toEqual(['house', undefined]);
    await syncRound();
    await syncRound();
    expect(balance(B)).toBe(1000);
    expect(balance(A)).toBe(900);
    expect(row(A, 'g1')).toMatchObject({ paid_by: 'partner', account_id: 'acc-test', house_funding: 'house', custom_my_weight_pct: 100 });
    expect(row(B, 'g1')).toMatchObject({ paid_by: 'me', account_id: null, house_funding: 'house', custom_my_weight_pct: 100 });
  });

  it('pago com dinheiro já recebido: sai da conta de quem gastou e não desconta de novo', async () => {
    await spend(B, 'g2', { houseFunding: 'received', accountId: 'acc-test' });
    await syncRound();
    expect([balance(A), balance(B)]).toEqual([1000, 900]);
    expect(row(A, 'g2')).toMatchObject({ account_id: null, house_funding: 'received', custom_my_weight_pct: 0 });
    expect(row(B, 'g2')).toMatchObject({ custom_my_weight_pct: 100 });
  });

  it('de quem tem a renda: conta inteiro nos dois e não mexe na conta do outro', async () => {
    const saved = await spend(A, 'g3', { accountId: 'acc-test' });
    expect(saved.houseFunding).toBe('house');
    await syncRound();
    expect([balance(A), balance(B)]).toEqual([900, 1000]);
    expect(row(B, 'g3')).toMatchObject({ paid_by: 'partner', account_id: null, custom_my_weight_pct: 100 });
  });

  it('o dinheiro já recebido não soma de novo nas despesas de quem tem a renda', async () => {
    await spend(A, 'm1', { amount: 300, accountId: 'acc-test' });
    await spend(B, 'm2', { amount: 40, houseFunding: 'received', accountId: 'acc-test' });
    await spend(B, 'm3', { amount: 25, houseFunding: 'house' });
    await syncRound();
    const months = async (db: TestDatabase) => [
      (await TransactionRepository.getMonthlySummary(db, '2026-12')).totalExpense,
      (await TransactionRepository.getSummaryByRange(db, '2026-12-01', '2026-12-31')).totalExpense,
      (await TransactionRepository.getCategoryExpensesByMonth(db, '2026-12'))[0].amount,
      (await TransactionRepository.getCategoryExpensesByRange(db, '2026-12-01', '2026-12-31'))[0].amount,
      (await TransactionRepository.getExpensesByPaymentMethod(db, '2026-12'))[0].amount,
      (await TransactionRepository.getMonthlyHistoryByRange(db, '2026-12-01', '2026-12-31'))[0].expense,
    ];
    expect(new Set(await months(A))).toEqual(new Set([325]));
    expect(new Set(await months(B))).toEqual(new Set([365]));
  });

  it('nunca vira dívida nem entra no acerto, mesmo voltando a dividir', async () => {
    await spend(A, 'a1', { accountId: 'acc-test' });
    await spend(B, 'b1', { houseFunding: 'house' });
    await spend(B, 'b2', { houseFunding: 'received', accountId: 'acc-test' });
    await syncRound();
    await tick();
    await HouseholdRepository.setMode(A, 'split', 'me');
    await syncRound();
    for (const db of [A, B]) {
      expect(await TransactionRepository.getOpenShared(db)).toEqual([]);
      const summary = await SharedExpenseRepository.getSharedSummary(db, '2026-12');
      expect([summary.myPaid, summary.partnerPaid, summary.netAmount]).toEqual([0, 0, 0]);
    }
    await spend(A, 'dividido', { accountId: 'acc-test' });
    expect((await TransactionRepository.getOpenShared(A)).map((t) => t.id)).toEqual(['dividido']);
    expect((await SharedExpenseRepository.getSharedSummary(A, '2026-12')).myPaid).toBe(100);
    await SharedExpenseRepository.settleMonth(A, '2026-12', 'acc-test');
    expect(row(A, 'dividido')!.settlement_id).not.toBeNull();
    expect(row(A, 'a1')!.settlement_id).toBeNull();
  });

  it('editar valor ajusta a conta da casa; o carimbo faz a edição viajar', async () => {
    await spend(B, 'g4', { houseFunding: 'house' });
    await syncRound();
    await edit(B, 'g4', { amount: 250 });
    await syncRound();
    expect([balance(A), balance(B)]).toEqual([750, 1000]);
    await edit(A, 'g4', { amount: 40 });
    await syncRound();
    expect([row(B, 'g4')!.amount, balance(A), balance(B)]).toEqual([40, 960, 1000]);
  });

  it('trocar a origem do dinheiro move o desconto de um aparelho para o outro', async () => {
    await spend(B, 'g5', { houseFunding: 'house' });
    await syncRound();
    await edit(B, 'g5', { houseFunding: 'received', accountId: 'acc-test' });
    await syncRound();
    expect([balance(A), balance(B)]).toEqual([1000, 900]);
    expect(row(A, 'g5')).toMatchObject({ account_id: null, house_funding: 'received' });
    await edit(B, 'g5', { houseFunding: 'house' });
    await syncRound();
    expect([balance(A), balance(B)]).toEqual([900, 1000]);
  });

  it('só trocar a origem, sem mudar mais nada, também sincroniza', async () => {
    await spend(B, 'g6', { houseFunding: 'received' });
    await syncRound();
    await edit(B, 'g6', { houseFunding: 'house' });
    await syncRound();
    expect([row(A, 'g6')!.house_funding, balance(A)]).toEqual(['house', 900]);
  });

  it('excluir devolve o dinheiro à conta da casa', async () => {
    await spend(B, 'g7', { houseFunding: 'house' });
    await syncRound();
    await tick();
    await TransactionRepository.delete(B, 'g7');
    await syncRound();
    expect(row(A, 'g7')).toBeUndefined();
    expect(balance(A)).toBe(1000);
  });

  it('gasto dividido de antes continua no acerto; o rascunho não o converte', async () => {
    await tick();
    await HouseholdRepository.setMode(A, 'split', 'me');
    await syncRound();
    await spend(A, 'velho', { accountId: 'acc-test' });
    await tick();
    await HouseholdRepository.setMode(A, 'single_income', 'me');
    await syncRound();
    await edit(A, 'velho', { amount: 120, houseFunding: 'house' });
    await syncRound();
    for (const db of [A, B]) {
      expect(row(db, 'velho')).toMatchObject({ house_funding: null, amount: 120 });
      expect((await TransactionRepository.getOpenShared(db)).map((t) => t.id)).toEqual(['velho']);
    }
  });

  it('só deixar de ser da casa tira do outro aparelho e devolve o dinheiro', async () => {
    await spend(B, 'g8', { houseFunding: 'house' });
    await syncRound();
    await edit(B, 'g8', { isShared: false });
    await syncRound();
    expect(row(A, 'g8')).toBeUndefined();
    expect(balance(A)).toBe(1000);
    expect(row(B, 'g8')!.house_funding).toBeNull();
  });

  it('parcelas da casa seguem a mesma regra', async () => {
    const list = await TransactionRepository.insertInstallmentsBatch(
      B,
      [1, 2].map((n) => ({
        title: 'Fogão', amount: 50, date: `2026-12-0${n}`, classification: 'despesa_variavel' as const,
        categoryId: 'cat-mercado', categoryName: 'Mercado', categoryIcon: 'cart', categoryColor: '#10B981',
        isShared: true, houseFunding: 'house' as const, installmentGroupId: 'grp', installmentNumber: n, totalInstallments: 2,
      }))
    );
    expect(list.map((t) => t.houseFunding)).toEqual(['house', 'house']);
    await syncRound();
    expect([balance(A), balance(B)]).toEqual([900, 1000]);
  });

  it('pacote antigo (v4), sem o modo: não muda nada do que já estava combinado', async () => {
    await spend(B, 'g9', { houseFunding: 'house' });
    await syncRound();
    const payload = await CoupleSyncService.buildLocalSyncPayload(B, 'userB');
    const old = JSON.parse(JSON.stringify(payload)) as CoupleSyncPayload;
    old.version = 4;
    delete old.household;
    delete old.houseBudgets;
    old.sharedTransactions.forEach((t) => {
      delete t.houseFunding;
      t.amount = 70;
      t.updatedAt = Date.now() + 1000;
    });
    await CoupleSyncService.mergePartnerPayload(A, old);
    expect((await HouseholdRepository.get(A)).mode).toBe('single_income');
    expect(row(A, 'g9')).toMatchObject({ amount: 70, house_funding: 'house', custom_my_weight_pct: 100 });
    expect(balance(A)).toBe(930);
  });
});

describe('conta da casa', () => {
  it('escolhida depois, desconta os gastos que já tinham chegado, uma vez só', async () => {
    await HouseholdRepository.setMode(A, 'single_income', 'me');
    await syncRound();
    await spend(B, 'c1', { houseFunding: 'house' });
    await spend(B, 'c2', { houseFunding: 'received' });
    await syncRound();
    expect(balance(A)).toBe(1000);
    expect(await HouseholdRepository.getPendingHouseSpending(A)).toEqual({ count: 1, total: 100 });
    await HouseholdRepository.setHouseAccount(A, 'acc-test', { linkPending: true });
    expect(balance(A)).toBe(900);
    expect(await HouseholdRepository.getPendingHouseSpending(A)).toEqual({ count: 0, total: 0 });
    await HouseholdRepository.setHouseAccount(A, 'acc-test', { linkPending: true });
    await syncRound();
    // c2 saiu da conta de quem gastou, na hora do lançamento
    expect([balance(A), balance(B)]).toEqual([900, 900]);
  });

  it('trocar de conta vale só para os próximos', async () => {
    await startSingleIncome();
    await spend(B, 'c3', { houseFunding: 'house' });
    await syncRound();
    await HouseholdRepository.setHouseAccount(A, 'acc-main', { linkPending: true });
    await spend(B, 'c4', { houseFunding: 'house' });
    await syncRound();
    expect([balance(A), balance(A, 'acc-main')]).toEqual([900, -100]);
  });

  it('conta desativada não é usada', async () => {
    await startSingleIncome();
    await A.runAsync("UPDATE accounts SET is_active = 0 WHERE id = 'acc-test'");
    expect((await HouseholdRepository.get(A)).accountId).toBeNull();
    await spend(B, 'c5', { houseFunding: 'house' });
    await syncRound();
    expect([balance(A), row(A, 'c5')!.account_id]).toEqual([1000, null]);
  });
});

describe('orçamento da casa', () => {
  const list = async (db: TestDatabase) => (await HouseBudgetRepository.getAll(db)).map((b) => [b.key, b.name, b.amount]);
  const mercado = { name: 'Mercado', icon: 'cart', color: '#10B981' };

  it('é o mesmo nos dois aparelhos, vale a última edição e a remoção viaja', async () => {
    await HouseBudgetRepository.save(A, { amount: 2000 });
    await HouseBudgetRepository.save(A, { ...mercado, categoryName: 'Mercado', amount: 600 });
    await syncRound();
    expect(await list(B)).toEqual([['total', 'Total da casa', 2000], ['cat:mercado', 'Mercado', 600]]);
    await tick();
    await HouseBudgetRepository.save(B, { ...mercado, categoryName: 'mercado', amount: 750.5 });
    await syncRound();
    expect(await list(A)).toEqual([['total', 'Total da casa', 2000], ['cat:mercado', 'mercado', 750.5]]);
    await tick();
    await HouseBudgetRepository.remove(A, 'cat:mercado');
    await syncRound();
    expect(await list(B)).toEqual([['total', 'Total da casa', 2000]]);
    // Voltar a definir depois de remover funciona
    await tick();
    await HouseBudgetRepository.save(B, { ...mercado, categoryName: 'Mercado', amount: 500 });
    await syncRound();
    expect(await list(A)).toContainEqual(['cat:mercado', 'Mercado', 500]);
  });

  it('recusa valor zerado ou inválido', async () => {
    await expect(HouseBudgetRepository.save(A, { amount: 0 })).rejects.toThrow('maior que zero');
    await expect(HouseBudgetRepository.save(A, { amount: Number.NaN })).rejects.toThrow('maior que zero');
  });
});

describe('backup e reset', () => {
  it('o backup guarda origem do dinheiro, modo e orçamento da casa', async () => {
    await startSingleIncome();
    await HouseBudgetRepository.save(A, { amount: 2000 });
    await spend(B, 'bk', { houseFunding: 'house' });
    await syncRound();
    const json = JSON.parse(await exportDatabaseToBackupJSON(A));
    const C = await createBootstrappedDatabase();
    await C.withTransactionAsync(() => replaceDatabaseDataFromBackup(C, json));
    expect(row(C, 'bk')).toMatchObject({ house_funding: 'house', account_id: 'acc-test', custom_my_weight_pct: 100 });
    expect((await HouseBudgetRepository.getAll(C)).map((b) => b.amount)).toEqual([2000]);
    // Pareado de novo, o modo escolhido continua
    await pair(C, 'userA');
    expect(await HouseholdRepository.get(C)).toMatchObject({ mode: 'single_income', earner: 'me', accountId: 'acc-test' });
    expect(balance(C)).toBe(900);
  });

  it('restaurar os padrões limpa o orçamento e a conta da casa', async () => {
    await startSingleIncome();
    await HouseBudgetRepository.save(A, { amount: 2000 });
    await resetDatabaseToDefaults(A);
    expect(await HouseBudgetRepository.getAll(A)).toEqual([]);
    expect((await HouseholdRepository.get(A)).accountId).toBeNull();
  });
});

describe('conectar os aparelhos', () => {
  const name = (db: TestDatabase, value: string) =>
    db.runAsync("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('profile_name', ?)", [value]);
  beforeEach(async () => {
    await CoupleSyncService.unpair(A);
    await CoupleSyncService.unpair(B);
    await name(A, 'Ana');
  });

  it('o convite conecta os dois lados, um papel para cada', async () => {
    const invite = await CoupleSyncService.createInvite(A);
    // Colado do meio de uma mensagem também vale
    expect(await CoupleSyncService.acceptInvite(B, `Oi! ${invite} beijo`)).toBe('Ana');
    expect(await CoupleSyncService.getSyncMetadata(A)).toMatchObject({ isPaired: true, deviceRole: 'userA' });
    expect(await CoupleSyncService.getSyncMetadata(B)).toMatchObject({ isPaired: true, deviceRole: 'userB', partnerName: 'Ana' });
    // Mostrar o convite de novo não troca a chave de quem já leu
    expect(await CoupleSyncService.createInvite(A)).toBe(invite);
  });

  it('recusa texto qualquer e o convite do próprio aparelho', async () => {
    const invite = await CoupleSyncService.createInvite(A);
    await expect(CoupleSyncService.acceptInvite(A, invite)).rejects.toThrow('deste celular');
    for (const text of ['', 'olá', '{"a":1}', '{"coupleSecretKey":"abc","folderId":"x"}']) {
      await expect(CoupleSyncService.acceptInvite(B, text)).rejects.toThrow('não é um convite');
    }
    expect((await CoupleSyncService.getSyncMetadata(B)).isPaired).toBe(false);
  });

  it('a chave Pix chega ao outro lado para pagar o acerto; quem não tem não apaga a digitada; desconectar limpa', async () => {
    const partnerKey = (db: TestDatabase) => AppSettingsRepository.get(db, SETTING_KEYS.partnerPixKey);
    await CoupleSyncService.acceptInvite(B, await CoupleSyncService.createInvite(A));
    await AppSettingsRepository.set(A, SETTING_KEYS.pixKey, 'ana@exemplo.com');
    await AppSettingsRepository.set(A, SETTING_KEYS.partnerPixKey, 'digitada@exemplo.com');
    await CoupleSyncService.importFromPartner(B, await CoupleSyncService.exportForPartner(A));
    await CoupleSyncService.importFromPartner(A, await CoupleSyncService.exportForPartner(B));
    expect(await partnerKey(B)).toBe('ana@exemplo.com');
    expect(await partnerKey(A)).toBe('digitada@exemplo.com');
    await CoupleSyncService.unpair(B);
    expect(await partnerKey(B)).toBeNull();
  });

  it('perfil sem nome ("Você") não vira o nome da outra pessoa', async () => {
    await name(A, 'Você');
    await CoupleSyncService.acceptInvite(B, await CoupleSyncService.createInvite(A));
    await CoupleSyncService.importFromPartner(B, await CoupleSyncService.exportForPartner(A));
    expect((await CoupleSyncService.getSyncMetadata(B)).partnerName ?? '').not.toBe('Você');
  });

  it('sincroniza por arquivo, sem Drive, e quem convidou descobre o nome da outra pessoa', async () => {
    await CoupleSyncService.acceptInvite(B, await CoupleSyncService.createInvite(A));
    await name(B, 'Bia');
    await HouseholdRepository.setMode(A, 'single_income', 'me');
    await HouseholdRepository.setHouseAccount(A, 'acc-test');
    await CoupleSyncService.importFromPartner(B, await CoupleSyncService.exportForPartner(A));
    await spend(B, 'arq', { houseFunding: 'house' });
    const file = await CoupleSyncService.exportForPartner(B);
    expect(file).not.toContain('Gasto arq');
    expect((await CoupleSyncService.importFromPartner(A, file)).mergedCount).toBe(1);
    expect(balance(A)).toBe(900);
    expect((await CoupleSyncService.getSyncMetadata(A)).partnerName).toBe('Bia');
    // Abrir o mesmo arquivo de novo não repete nada
    expect((await CoupleSyncService.importFromPartner(A, file)).mergedCount).toBe(0);
    expect(balance(A)).toBe(900);
  });

  it('arquivo do próprio aparelho ou de outro casal não entra', async () => {
    await CoupleSyncService.acceptInvite(B, await CoupleSyncService.createInvite(A));
    const mine = await CoupleSyncService.exportForPartner(A);
    await expect(CoupleSyncService.importFromPartner(A, mine)).rejects.toThrow('saiu deste celular');
    await CoupleSyncService.unpair(B);
    await CoupleSyncService.createInvite(B);
    await expect(CoupleSyncService.importFromPartner(B, mine)).rejects.toThrow('chave do casal não confere');
    await CoupleSyncService.unpair(B);
    await expect(CoupleSyncService.importFromPartner(B, mine)).rejects.toThrow('não está conectado');
  });
});
