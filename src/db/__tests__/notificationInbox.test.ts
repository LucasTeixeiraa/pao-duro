/**
 * Fila de notificações (PR #5A) no banco real (node:sqlite): ingestão com
 * deduplicação, fusão Wallet ↔ emissor, vínculo, sugestão e revisão; aprovação
 * atômica em lote, desfazer o lote e descartar.
 */
import { NotificationInboxRepository } from '../repositories/NotificationInboxRepository';
import { RawNotification } from '../../domain/notifications/types';
import { CoupleSyncService } from '../../services/coupleSyncService';
import { EventRepository } from '../repositories/EventRepository';
import { HouseholdRepository } from '../repositories/HouseholdRepository';
import { createBootstrappedDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

const T0 = new Date(2026, 11, 14, 12, 30).getTime();
const NU = 'com.nu.production';
const SWILE = 'com.swile.app';
const SAMSUNG = 'com.samsung.android.spay';

const raw = (packageName: string, title: string, text: string, postedAt = T0): RawNotification => ({
  packageName,
  title,
  text,
  postedAt,
});

const nuCredit = (text = 'Compra de R$ 52,90 APROVADA em PADARIA PAO QUENTE para o cartão com final 1234.', at = T0) =>
  raw(NU, 'Compra aprovada', text, at);
const nuDebit = (at = T0) => raw(NU, 'Compra no débito aprovada', 'Compra no débito de R$ 23,50 APROVADA em MERCADO BOM PRECO.', at);
const nuPixIn = (at = T0) => raw(NU, 'Transferência recebida', 'Você recebeu uma transferência de R$ 1.200,00 de EMPRESA EXEMPLO LTDA.', at);

type Row = Record<string, unknown>;
const rows = (db: TestDatabase, where = '1 = 1'): Row[] =>
  db.raw.prepare(`SELECT * FROM notification_inbox WHERE ${where} ORDER BY occurred_at, id`).all() as Row[];
const balance = (db: TestDatabase, id: string) =>
  (db.raw.prepare('SELECT balance FROM accounts WHERE id = ?').get(id) as { balance: number }).balance;
const txCount = (db: TestDatabase) => (db.raw.prepare('SELECT COUNT(*) AS n FROM transactions').get() as { n: number }).n;

async function setup(): Promise<TestDatabase> {
  const db = await createBootstrappedDatabase();
  db.raw.exec(`
    INSERT INTO accounts (id, name, type, balance, created_at, institution, modality) VALUES
      ('acc-nu', 'Nubank', 'checking', 1000, 1, 'nubank', 'conta'),
      ('acc-sw-voucher', 'Swile Voucher', 'voucher', 500, 1, 'swile', 'voucher'),
      ('acc-sw-total', 'Swile Total', 'checking', 200, 1, 'swile', 'total');
    INSERT INTO credit_cards (id, name, last_digits, credit_limit, closing_day, due_day, color, created_at, account_id, institution)
    VALUES ('card-nu', 'Nubank', '1234', 5000, 3, 10, '#8B5CF6', 1, 'acc-nu', 'nubank');
  `);
  await insertCategory(db, 'cat-padaria', 'Padaria', ['Pães']);
  await insertCategory(db, 'cat-mercado', 'Mercado');
  await insertCategory(db, 'cat-restaurante', 'Restaurante');
  await insertCategory(db, 'cat-salario', 'Salário', [], 'receita');
  db.raw.exec(`
    INSERT INTO category_rules (id, pattern, category_id, category_name, match_count, last_used_at)
    VALUES ('rule-mercado', 'mercado', 'cat-mercado', 'Mercado', 4, 1),
           ('rule-restaurante', 'restaurante', 'cat-restaurante', 'Restaurante', 2, 1);
  `);
  return db;
}

const ingest = (db: TestDatabase, raws: RawNotification[]) =>
  NotificationInboxRepository.ingest(db, raws, { testMode: false });

describe('ingestão', () => {
  it('compra no crédito vira item pendente no cartão do emissor, com valor em centavos', async () => {
    const db = await setup();
    const summary = await ingest(db, [nuCredit()]);

    expect(summary).toMatchObject({ inserted: 1, merged: 0, repeated: 0 });
    expect(rows(db)).toEqual([
      expect.objectContaining({
        source_package: NU,
        institution: 'nubank',
        modality: 'credito',
        intent: 'compra',
        amount_cents: 5290,
        merchant: 'PADARIA PAO QUENTE',
        merchant_norm: 'padaria pao quente',
        last_digits: '1234',
        occurred_at: T0,
        status: 'pending',
        credit_card_id: 'card-nu',
        account_id: null,
        is_shared: 0,
        requires_review: 0,
      }),
    ]);
  });

  it('ruído, app desconhecido e notificação sem valor são descartados com o motivo', async () => {
    const db = await setup();
    const summary = await ingest(db, [
      raw(NU, 'Código', 'Seu código de verificação é 123456'),
      raw('com.whatsapp', 'Oi', 'Me passa R$ 10,00'),
      raw(NU, 'Novidade', 'Conheça a nova função do app'),
    ]);
    expect(summary.inserted).toBe(0);
    expect(summary.discarded).toEqual({ ruido: 1, pacote_desconhecido: 1, sem_valor: 1 });
    expect(rows(db)).toHaveLength(0);
  });

  it('a mesma notificação entregue duas vezes entra uma vez só', async () => {
    const db = await setup();
    await ingest(db, [nuCredit()]);
    const again = await ingest(db, [nuCredit(), nuCredit()]);
    expect(again).toMatchObject({ inserted: 0, repeated: 2 });
    expect(rows(db)).toHaveLength(1);
  });

  it('débito vai para a conta; Swile voucher e total vão para contas diferentes', async () => {
    const db = await setup();
    await ingest(db, [
      nuDebit(),
      raw(SWILE, 'Pagamento aprovado', 'Você pagou R$ 32,50 em RESTAURANTE SABOR com seu saldo Refeição.', T0 + 1),
      raw(SWILE, 'Pagamento aprovado', 'Você pagou R$ 59,90 em LIVRARIA LER com seu saldo Swile Total.', T0 + 2),
    ]);
    expect(rows(db).map((r) => [r.merchant, r.account_id, r.credit_card_id])).toEqual([
      ['MERCADO BOM PRECO', 'acc-nu', null],
      ['RESTAURANTE SABOR', 'acc-sw-voucher', null],
      ['LIVRARIA LER', 'acc-sw-total', null],
    ]);
  });

  it('sugere a categoria pelo histórico do estabelecimento antes da regra aprendida', async () => {
    const db = await setup();
    db.raw.exec(`
      INSERT INTO transactions (id, title, amount, date, classification, category_id, category_name,
        category_icon, category_color, subcategory, created_at)
      VALUES ('tx-old', 'Padaria Pão Quente', 9.5, '2026-11-02', 'despesa_variavel', 'cat-padaria', 'Padaria',
        'cart', '#10B981', 'Pães', 1);
    `);
    await ingest(db, [nuCredit(), nuDebit(T0 + 1)]);
    expect(rows(db).map((r) => [r.merchant, r.category_id, r.subcategory])).toEqual([
      ['PADARIA PAO QUENTE', 'cat-padaria', 'Pães'],
      ['MERCADO BOM PRECO', 'cat-mercado', null],
    ]);
  });

  it('marca o possível duplicado de um lançamento já feito à mão', async () => {
    const db = await setup();
    db.raw.exec(`
      INSERT INTO transactions (id, title, amount, date, classification, category_id, category_name,
        category_icon, category_color, created_at)
      VALUES ('tx-manual', 'Mercado', 23.5, '2026-12-14T12:10', 'despesa_variavel', 'cat-mercado', 'Mercado',
        'cart', '#10B981', 1);
    `);
    await ingest(db, [nuDebit()]);
    expect(rows(db)[0]).toMatchObject({ duplicate_of_tx_id: 'tx-manual', status: 'pending' });
  });

  it('casal pareado + regra de divisão: compartilhado e com revisão obrigatória', async () => {
    const db = await setup();
    db.raw.exec(`
      INSERT INTO app_settings (key, value) VALUES
        ('couple_secret_key', 'k'), ('couple_device_role', 'a'), ('couple_sync_folder_id', 'f');
      INSERT INTO couple_split_rules (id, category_id, subcategory, mode, my_pct, created_at, updated_at)
      VALUES ('split-1', 'cat-mercado', '', 'proportional', NULL, 1, 1);
    `);
    await ingest(db, [nuDebit()]);
    expect(rows(db)[0]).toMatchObject({ category_id: 'cat-mercado', is_shared: 1, requires_review: 1 });
  });

  it('transferência própria (Caixinha) entra sempre com revisão', async () => {
    const db = await setup();
    await ingest(db, [raw(NU, 'Dinheiro guardado', 'Você guardou R$ 200,00 na sua Caixinha Viagem.')]);
    expect(rows(db)[0]).toMatchObject({ intent: 'transferencia_propria', requires_review: 1, category_id: null });
  });
});

describe('fusão Wallet ↔ emissor', () => {
  const wallet = (at = T0) =>
    raw(SAMSUNG, 'Samsung Wallet', 'Pagamento de R$ 32,50 em RESTAURANTE SABOR com cartão •••• 5555', at);
  const swile = (at = T0) =>
    raw(SWILE, 'Pagamento aprovado', 'Você pagou R$ 32,50 em RESTAURANTE SABOR com seu saldo Refeição.', at);

  it('Wallet chega primeiro: o item do emissor fica e o da Wallet é fundido nele', async () => {
    const db = await setup();
    await ingest(db, [wallet()]);
    const summary = await ingest(db, [swile(T0 + 60_000)]);
    expect(summary).toMatchObject({ inserted: 1, merged: 1 });

    const [w, s] = rows(db);
    expect(s).toMatchObject({ institution: 'swile', status: 'pending', account_id: 'acc-sw-voucher' });
    expect(w).toMatchObject({ institution: 'samsung_wallet', status: 'merged', merged_into_id: s.id });
    expect(rows(db, "status = 'pending'")).toHaveLength(1);
  });

  it('emissor chega primeiro: a Wallet entra já fundida e completa o que faltava', async () => {
    const db = await setup();
    await ingest(db, [raw(SWILE, 'Pagamento aprovado', 'Você pagou R$ 32,50 com seu saldo Refeição.')]);
    await ingest(db, [wallet(T0 + 30_000)]);

    const [s, w] = rows(db);
    expect(w).toMatchObject({ status: 'merged', merged_into_id: s.id });
    expect(s).toMatchObject({
      status: 'pending',
      merchant: 'RESTAURANTE SABOR',
      last_digits: '5555',
      category_id: 'cat-restaurante',
    });
  });

  it('fora da janela de 3 minutos são duas compras', async () => {
    const db = await setup();
    await ingest(db, [wallet(), swile(T0 + 180_001)]);
    expect(rows(db, "status = 'pending'")).toHaveLength(2);
  });
});

describe('aprovação em lote, desfazer e descartar', () => {
  async function pendingIds(db: TestDatabase): Promise<string[]> {
    return (await NotificationInboxRepository.listPending(db)).map((i) => i.id);
  }

  it('aprova num lote só: lançamentos criados, saldos ajustados, itens apontam para o lançamento', async () => {
    const db = await setup();
    await ingest(db, [nuCredit(), nuDebit(T0 + 1), nuPixIn(T0 + 2)]);
    const ids = await pendingIds(db);
    // A entrada precisa de categoria escolhida pelo usuário (sem histórico nem regra)
    await NotificationInboxRepository.updateSuggestion(db, ids[2], { categoryId: 'cat-salario', subcategory: null });
    await NotificationInboxRepository.updateSuggestion(db, ids[0], { categoryId: 'cat-padaria', subcategory: 'Pães' });

    const batchId = await NotificationInboxRepository.approve(db, ids);

    expect(batchId).toMatch(/^batch-/);
    const txs = db.raw
      .prepare('SELECT title, amount, date, classification, category_id, subcategory, account_id, credit_card_id FROM transactions ORDER BY rowid')
      .all();
    expect(txs).toEqual([
      expect.objectContaining({
        title: 'PADARIA PAO QUENTE',
        amount: 52.9,
        date: '2026-12-14T12:30',
        classification: 'despesa_variavel',
        category_id: 'cat-padaria',
        subcategory: 'Pães',
        credit_card_id: 'card-nu',
        account_id: null,
      }),
      expect.objectContaining({ title: 'MERCADO BOM PRECO', amount: 23.5, account_id: 'acc-nu', category_id: 'cat-mercado' }),
      expect.objectContaining({ title: 'EMPRESA EXEMPLO LTDA', amount: 1200, classification: 'receita', account_id: 'acc-nu' }),
    ]);
    // Crédito não mexe em conta; débito tira, entrada põe
    expect(balance(db, 'acc-nu')).toBeCloseTo(1000 - 23.5 + 1200, 2);
    expect(rows(db).every((r) => r.status === 'approved' && r.approval_batch_id === batchId && r.transaction_id)).toBe(true);
  });

  it('compra feita durante uma viagem já entra nela; entrada de dinheiro não', async () => {
    const db = await setup();
    const trip = await EventRepository.save(db, {
      name: 'Praia', startDate: '2026-12-14', endDate: '2026-12-15', budget: null, color: '#06B6D4',
    });
    await ingest(db, [nuDebit(), nuPixIn(T0 + 1)]);
    const ids = await pendingIds(db);
    await NotificationInboxRepository.updateSuggestion(db, ids[1], { categoryId: 'cat-salario', subcategory: null });
    await NotificationInboxRepository.approve(db, ids);
    expect(db.raw.prepare('SELECT classification, event_id FROM transactions ORDER BY rowid').all()).toEqual([
      { classification: 'despesa_variavel', event_id: trip.id },
      { classification: 'receita', event_id: null },
    ]);
  });

  it('é tudo ou nada: um item sem categoria, ou com revisão pendente, barra o lote inteiro', async () => {
    const db = await setup();
    await ingest(db, [nuDebit(), nuPixIn(T0 + 1)]);
    const ids = await pendingIds(db);

    await expect(NotificationInboxRepository.approve(db, ids)).rejects.toThrow(/categoria/i);
    expect(txCount(db)).toBe(0);
    expect(balance(db, 'acc-nu')).toBe(1000);
    expect(rows(db).every((r) => r.status === 'pending')).toBe(true);

    await ingest(db, [raw(NU, 'Dinheiro guardado', 'Você guardou R$ 200,00 na sua Caixinha Viagem.', T0 + 5)]);
    const review = rows(db, "intent = 'transferencia_propria'")[0].id as string;
    await expect(NotificationInboxRepository.approve(db, [ids[0], review])).rejects.toThrow(/revis/i);
    expect(txCount(db)).toBe(0);
  });

  it('desfazer o lote apaga os lançamentos, devolve os saldos e volta os itens para pendente', async () => {
    const db = await setup();
    await ingest(db, [nuDebit()]);
    const ids = await pendingIds(db);
    const batchId = await NotificationInboxRepository.approve(db, ids);
    expect(balance(db, 'acc-nu')).toBeCloseTo(976.5, 2);

    await NotificationInboxRepository.undoBatch(db, batchId);

    expect(txCount(db)).toBe(0);
    expect(balance(db, 'acc-nu')).toBeCloseTo(1000, 2);
    expect(rows(db)[0]).toMatchObject({ status: 'pending', transaction_id: null, approval_batch_id: null });
  });

  it('descartar tira da fila; item descartado não pode ser aprovado', async () => {
    const db = await setup();
    await ingest(db, [nuDebit()]);
    const ids = await pendingIds(db);
    await NotificationInboxRepository.dismiss(db, ids);

    expect(rows(db)[0]).toMatchObject({ status: 'dismissed' });
    expect(await pendingIds(db)).toEqual([]);
    await expect(NotificationInboxRepository.approve(db, ids)).rejects.toThrow();
  });
});

describe('revisão, vínculo e contador (PR #5B)', () => {
  const pending = (db: TestDatabase) => NotificationInboxRepository.listPending(db);
  const pairCouple = (db: TestDatabase) =>
    db.raw.exec(`
      INSERT INTO app_settings (key, value) VALUES
        ('couple_secret_key', 'k'), ('couple_device_role', 'a'), ('couple_sync_folder_id', 'f');
      INSERT INTO couple_split_rules (id, category_id, subcategory, mode, my_pct, created_at, updated_at)
      VALUES ('split-1', 'cat-mercado', '', 'proportional', NULL, 1, 1);
    `);

  it('countPending conta só os pendentes', async () => {
    const db = await setup();
    expect(await NotificationInboxRepository.countPending(db)).toBe(0);
    await ingest(db, [nuDebit(), nuPixIn(T0 + 1)]);
    const [first] = await pending(db);
    await NotificationInboxRepository.dismiss(db, [first.id]);
    expect(await NotificationInboxRepository.countPending(db)).toBe(1);
  });

  it('updateLink troca a conta por um cartão (e vice-versa), um de cada vez', async () => {
    const db = await setup();
    await ingest(db, [nuDebit()]);
    const [item] = await pending(db);

    await NotificationInboxRepository.updateLink(db, item.id, { creditCardId: 'card-nu' });
    expect(rows(db)[0]).toMatchObject({ credit_card_id: 'card-nu', account_id: null });

    await NotificationInboxRepository.updateLink(db, item.id, { accountId: 'acc-sw-total' });
    expect(rows(db)[0]).toMatchObject({ credit_card_id: null, account_id: 'acc-sw-total' });
  });

  it('updateLink recusa conta inexistente, entrada no cartão e item que não está pendente', async () => {
    const db = await setup();
    await ingest(db, [nuDebit(), nuPixIn(T0 + 1)]);
    const [debit, income] = await pending(db);

    await expect(NotificationInboxRepository.updateLink(db, debit.id, { accountId: 'acc-nao-existe' })).rejects.toThrow(/conta/i);
    await expect(NotificationInboxRepository.updateLink(db, income.id, { creditCardId: 'card-nu' })).rejects.toThrow(/entrada/i);
    await NotificationInboxRepository.dismiss(db, [debit.id]);
    await expect(NotificationInboxRepository.updateLink(db, debit.id, { accountId: 'acc-nu' })).rejects.toThrow(/pendente/i);
    expect(rows(db, `id = '${income.id}'`)[0]).toMatchObject({ account_id: 'acc-nu', credit_card_id: null });
  });

  it('item compartilhado só é aprovado sozinho e com a revisão confirmada; vira lançamento dividido', async () => {
    const db = await setup();
    pairCouple(db);
    await ingest(db, [nuDebit(), nuCredit(undefined, T0 + 1)]);
    const [shared, other] = await pending(db);
    expect(shared).toMatchObject({ isShared: true, requiresReview: true });
    await NotificationInboxRepository.updateSuggestion(db, other.id, { categoryId: 'cat-padaria', subcategory: null });

    // Sem confirmar, ou em lote, não passa
    await expect(NotificationInboxRepository.approve(db, [shared.id])).rejects.toThrow(/revis/i);
    await expect(
      NotificationInboxRepository.approve(db, [shared.id, other.id], { reviewed: true })
    ).rejects.toThrow(/um por vez/i);
    expect(txCount(db)).toBe(0);

    const batchId = await NotificationInboxRepository.approve(db, [shared.id], { reviewed: true });
    const tx = db.raw.prepare('SELECT is_shared, account_id FROM transactions').get();
    expect(tx).toEqual({ is_shared: 1, account_id: 'acc-nu' });

    // Desfazer devolve o item para a revisão
    await NotificationInboxRepository.undoBatch(db, batchId);
    expect(rows(db, `id = '${shared.id}'`)[0]).toMatchObject({ status: 'pending', requires_review: 1 });
  });

  it('a confirmação de revisão não vale para transferência própria nem pagamento de fatura', async () => {
    const db = await setup();
    await ingest(db, [raw(NU, 'Dinheiro guardado', 'Você guardou R$ 200,00 na sua Caixinha Viagem.')]);
    const [item] = await pending(db);
    await expect(NotificationInboxRepository.approve(db, [item.id], { reviewed: true })).rejects.toThrow(/revis/i);
    expect(txCount(db)).toBe(0);
  });
});

describe('forma de pagamento (v22)', () => {
  async function withMethods(): Promise<TestDatabase> {
    const db = await setup();
    db.raw.exec(`
      DELETE FROM payment_methods;
      INSERT INTO payment_methods (id, name, icon, color, is_favorite, display_order, account_id) VALUES
        ('pm-pix', 'PIX', 'flash-outline', '#10B981', 1, 0, 'acc-nu'),
        ('pm-deb', 'Cartão de Débito', 'card-outline', '#10B981', 0, 1, 'acc-nu'),
        ('pm-cred', 'Cartão de Crédito', 'card-outline', '#10B981', 0, 2, NULL),
        ('pm-swile', 'Swile Voucher', 'gift-outline', '#10B981', 0, 3, 'acc-sw-voucher');
    `);
    return db;
  }
  const first = (db: TestDatabase) => rows(db)[0] as { id: string } & Row;

  it('a fila já chega com a forma sugerida, e o lançamento aprovado leva id e nome dela', async () => {
    const db = await withMethods();
    await ingest(db, [nuDebit()]);
    expect(first(db).payment_method_id).toBe('pm-deb');
    await NotificationInboxRepository.approve(db, [first(db).id]);
    expect(db.raw.prepare('SELECT payment_method_id, payment_method_name, account_id FROM transactions').get()).toEqual({
      payment_method_id: 'pm-deb', payment_method_name: 'Cartão de Débito', account_id: 'acc-nu',
    });
  });

  it('escolher a forma troca a conta para a padrão dela', async () => {
    const db = await withMethods();
    await ingest(db, [nuDebit()]);
    await NotificationInboxRepository.updatePaymentMethod(db, first(db).id, 'pm-swile');
    expect(first(db)).toMatchObject({ payment_method_id: 'pm-swile', account_id: 'acc-sw-voucher', credit_card_id: null });
  });

  it('escolher crédito leva para o cartão; com dois do mesmo banco, pede a escolha', async () => {
    const db = await withMethods();
    await ingest(db, [nuDebit()]);
    await NotificationInboxRepository.updatePaymentMethod(db, first(db).id, 'pm-cred');
    expect(first(db)).toMatchObject({ account_id: null, credit_card_id: 'card-nu' });

    db.raw.exec("INSERT INTO credit_cards (id, name, credit_limit, closing_day, due_day, color, created_at, institution) VALUES ('card-2', 'Outro', 100, 1, 8, '#000000', 1, 'nubank')");
    await NotificationInboxRepository.updatePaymentMethod(db, first(db).id, 'pm-pix');
    await NotificationInboxRepository.updatePaymentMethod(db, first(db).id, 'pm-cred');
    expect(first(db)).toMatchObject({ account_id: null, credit_card_id: null });
  });

  it('trocar a conta à mão mantém a forma; ir para um cartão troca para a forma de crédito', async () => {
    const db = await withMethods();
    await ingest(db, [nuDebit()]);
    await NotificationInboxRepository.updateLink(db, first(db).id, { accountId: 'acc-sw-total' });
    expect(first(db)).toMatchObject({ payment_method_id: 'pm-deb', account_id: 'acc-sw-total' });
    await NotificationInboxRepository.updateLink(db, first(db).id, { creditCardId: 'card-nu' });
    expect(first(db)).toMatchObject({ payment_method_id: 'pm-cred', credit_card_id: 'card-nu' });
    await NotificationInboxRepository.updateLink(db, first(db).id, { accountId: 'acc-nu' });
    expect(first(db).payment_method_id).toBe('pm-deb');
  });

  it('entrada não aceita forma de crédito; forma inexistente é recusada', async () => {
    const db = await withMethods();
    await ingest(db, [nuPixIn()]);
    expect(first(db).payment_method_id).toBe('pm-pix');
    await expect(NotificationInboxRepository.updatePaymentMethod(db, first(db).id, 'pm-cred')).rejects.toThrow();
    await expect(NotificationInboxRepository.updatePaymentMethod(db, first(db).id, 'nada')).rejects.toThrow();
  });

  it('sem formas cadastradas compatíveis, aprova como antes', async () => {
    const db = await setup();
    db.raw.exec('DELETE FROM payment_methods');
    await ingest(db, [nuDebit()]);
    expect(first(db).payment_method_id).toBeNull();
    await NotificationInboxRepository.approve(db, [first(db).id]);
    expect(txCount(db)).toBe(1);
  });
});

describe('casal com uma renda só', () => {
  const start = async (earner: 'me' | 'partner') => {
    const db = await setup();
    await CoupleSyncService.setPairingInfo(db, {
      coupleSecretKey: 'k', folderId: 'f', partnerName: 'Bia', deviceRole: 'userA',
    });
    await HouseholdRepository.setMode(db, 'single_income', earner);
    return db;
  };
  const saved = (db: TestDatabase) =>
    db.raw.prepare('SELECT is_shared, house_funding, account_id FROM transactions').all() as Row[];

  it('gasto entra como da casa sem pedir revisão; entrada continua só minha', async () => {
    const db = await start('me');
    await ingest(db, [nuDebit(), nuPixIn()]);
    expect(rows(db, "intent != 'entrada'")).toEqual([expect.objectContaining({ is_shared: 1, requires_review: 0 })]);
    expect(rows(db, "intent = 'entrada'")).toEqual([expect.objectContaining({ is_shared: 0 })]);
    const [item] = await NotificationInboxRepository.listPending(db).then((l) => l.filter((i) => i.intent !== 'entrada'));
    await NotificationInboxRepository.approve(db, [item.id]);
    expect(saved(db)).toEqual([expect.objectContaining({ is_shared: 1, house_funding: 'house' })]);
  });

  it('no aparelho de quem não tem renda, o aviso é da conta dela: dinheiro já recebido', async () => {
    const db = await start('partner');
    await ingest(db, [nuDebit()]);
    const [item] = await NotificationInboxRepository.listPending(db);
    await NotificationInboxRepository.approve(db, [item.id]);
    expect(saved(db)).toEqual([expect.objectContaining({ is_shared: 1, house_funding: 'received', account_id: 'acc-nu' })]);
  });

  it('desligado para um item, continua desligado depois de trocar a categoria', async () => {
    const db = await start('me');
    await ingest(db, [nuDebit()]);
    const [item] = await NotificationInboxRepository.listPending(db);
    await NotificationInboxRepository.setShared(db, item.id, false);
    await NotificationInboxRepository.updateSuggestion(db, item.id, { categoryId: 'cat-padaria', subcategory: null });
    await NotificationInboxRepository.approve(db, [item.id]);
    expect(saved(db)).toEqual([expect.objectContaining({ is_shared: 0, house_funding: null })]);
    await expect(NotificationInboxRepository.setShared(db, item.id, true)).rejects.toThrow('pendente');
  });
});
