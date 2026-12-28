/** Viagens e eventos (v24): vínculo com lançamentos, exclusão, backup e captura do banco. */
import * as v24 from '../migrations/v24_spending_events';
import { exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from '../backupRestore';
import { bootstrapDatabase } from '../bootstrap';
import { linkableTransactions } from '../../domain/events/events';
import { EventRepository, TransactionRepository } from '../repositories';
import { createBootstrappedDatabase, createTestDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

let db: TestDatabase;
beforeEach(async () => {
  db = await createBootstrappedDatabase();
  insertCategory(db, 'cat-lazer', 'Lazer');
});
afterEach(() => db.raw.close());

const spend = (id: string, date: string, over: Record<string, unknown> = {}) =>
  TransactionRepository.insert(db, {
    id, title: id, amount: 10, date: `${date}T12:00`, classification: 'despesa_variavel', categoryId: 'cat-lazer',
    categoryName: 'Lazer', categoryIcon: 'x', categoryColor: '#111', ...over,
  });
const eventOf = (id: string) =>
  (db.raw.prepare('SELECT event_id FROM transactions WHERE id = ?').get(id) as { event_id: string | null }).event_id;
const trip = { name: ' Praia ', startDate: '2026-12-20', endDate: '2026-12-29', budget: 1000, color: '#06B6D4' };

describe('EventRepository', () => {
  it('cria, edita e lista do mais recente para o mais antigo', async () => {
    const a = await EventRepository.save(db, trip);
    await EventRepository.save(db, { ...trip, name: 'Natal', startDate: '2026-12-24', endDate: '2026-12-25', budget: null });
    await EventRepository.save(db, { ...trip, id: a.id, budget: 1500.5 });
    const list = await EventRepository.getAll(db);
    expect(list.map((e) => [e.name, e.budget])).toEqual([['Natal', null], ['Praia', 1500.5]]);
    expect(list[1].createdAt).toBe(a.createdAt);
  });

  it('recusa nome vazio e fim antes do começo', async () => {
    await expect(EventRepository.save(db, { ...trip, name: ' ' })).rejects.toThrow('nome');
    await expect(EventRepository.save(db, { ...trip, endDate: '2026-12-01' })).rejects.toThrow('data');
  });

  it('o lançamento guarda o evento ao inserir, parcelar e editar', async () => {
    const e = await EventRepository.save(db, trip);
    const saved = await spend('t1', '2026-12-21', { eventId: e.id });
    expect(saved.eventId).toBe(e.id);
    expect((await TransactionRepository.getAll(db))[0].eventId).toBe(e.id);
    await TransactionRepository.update(db, { ...saved, title: 'Novo nome' });
    expect(eventOf('t1')).toBe(e.id);
    await TransactionRepository.update(db, { ...saved, eventId: undefined });
    expect(eventOf('t1')).toBeNull();
    const [p1, p2] = await TransactionRepository.insertInstallmentsBatch(db, [
      { ...saved, id: 'p1', eventId: e.id }, { ...saved, id: 'p2', eventId: e.id },
    ]);
    expect([eventOf(p1.id), eventOf(p2.id)]).toEqual([e.id, e.id]);
  });

  it('juntar os gastos das datas pega só despesa variável sem evento', async () => {
    const other = await EventRepository.save(db, { ...trip, name: 'Outro' });
    await spend('dentro', '2026-12-29');
    await spend('fora', '2026-12-30');
    await spend('de-outro', '2026-12-22', { eventId: other.id });
    await spend('fixa', '2026-12-22', { classification: 'despesa_fixa' });
    await spend('receita', '2026-12-22', { classification: 'receita' });
    const e = await EventRepository.save(db, trip);
    expect(linkableTransactions(e, await TransactionRepository.getAll(db)).map((t) => t.id)).toEqual(['dentro']);
    expect(await EventRepository.linkByDates(db, e)).toBe(1);
    expect(['dentro', 'fora', 'de-outro', 'fixa', 'receita'].map(eventOf)).toEqual([e.id, null, other.id, null, null]);
  });

  it('excluir o evento solta os lançamentos, sem apagar nenhum', async () => {
    const e = await EventRepository.save(db, trip);
    await spend('t1', '2026-12-21', { eventId: e.id });
    await EventRepository.remove(db, e.id);
    expect(await EventRepository.getAll(db)).toEqual([]);
    expect(eventOf('t1')).toBeNull();
  });
});

describe('backup', () => {
  it('leva os eventos e os vínculos; vínculo para evento que não veio é ignorado; backup antigo funciona', async () => {
    const e = await EventRepository.save(db, trip);
    await spend('t1', '2026-12-21', { eventId: e.id });
    const payload = JSON.parse(await exportDatabaseToBackupJSON(db));
    const other = await createBootstrappedDatabase();
    const restore = (data: unknown) =>
      other.withTransactionAsync(() => replaceDatabaseDataFromBackup(other, data as Parameters<typeof replaceDatabaseDataFromBackup>[1]));
    await restore(payload);
    expect(await EventRepository.getAll(other)).toEqual([e]);
    expect((await TransactionRepository.getAll(other))[0].eventId).toBe(e.id);

    const { spendingEvents: _gone, ...old } = payload;
    await restore(old);
    expect(await EventRepository.getAll(other)).toEqual([]);
    expect((await TransactionRepository.getAll(other))[0].eventId).toBeUndefined();
    other.raw.close();
  });
});

describe('v24', () => {
  it('a migration sozinha acrescenta a coluna e a tabela, e pode rodar de novo', async () => {
    const fresh = createTestDatabase();
    await bootstrapDatabase(fresh);
    fresh.raw.exec('ALTER TABLE transactions DROP COLUMN event_id; DROP TABLE spending_events;');
    await v24.up(fresh);
    await v24.up(fresh);
    expect((fresh.raw.prepare('PRAGMA table_info(transactions)').all() as { name: string }[]).some((c) => c.name === 'event_id')).toBe(true);
    expect(await EventRepository.getAll(fresh)).toEqual([]);
    fresh.raw.close();
  });
});
