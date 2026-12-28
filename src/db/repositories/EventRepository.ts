import { SQLiteDatabase } from 'expo-sqlite';
import type { SpendingEvent } from '../../domain/events/events';
import { roundTo2Decimals } from '../../utils/currencyMath';

interface EventRow {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  budget: number | null;
  color: string;
  created_at: number;
}

export type EventInput = Omit<SpendingEvent, 'id' | 'createdAt'> & { id?: string };

const mapRow = (r: EventRow): SpendingEvent => ({
  id: r.id,
  name: r.name,
  startDate: r.start_date,
  endDate: r.end_date,
  budget: r.budget,
  color: r.color,
  createdAt: r.created_at,
});

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export const EventRepository = {
  /** Do mais recente para o mais antigo. */
  async getAll(db: SQLiteDatabase): Promise<SpendingEvent[]> {
    const rows = await db.getAllAsync<EventRow>(
      'SELECT * FROM spending_events ORDER BY start_date DESC, created_at DESC'
    );
    return rows.map(mapRow);
  },

  async save(db: SQLiteDatabase, input: EventInput): Promise<SpendingEvent> {
    const name = input.name.trim();
    if (!name) throw new Error('Dê um nome para a viagem ou o evento.');
    if (!ISO_DAY.test(input.startDate) || !ISO_DAY.test(input.endDate) || input.endDate < input.startDate) {
      throw new Error('A data do fim precisa ser igual ou depois do começo.');
    }
    const id = input.id ?? `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const budget = input.budget !== null && input.budget > 0 ? roundTo2Decimals(input.budget) : null;
    await db.runAsync(
      `INSERT INTO spending_events (id, name, start_date, end_date, budget, color, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, start_date = excluded.start_date,
         end_date = excluded.end_date, budget = excluded.budget, color = excluded.color`,
      [id, name, input.startDate, input.endDate, budget, input.color, Date.now()]
    );
    const row = await db.getFirstAsync<EventRow>('SELECT * FROM spending_events WHERE id = ?', [id]);
    if (!row) throw new Error('Não foi possível salvar.');
    return mapRow(row);
  },

  /** Exclui o evento; os lançamentos ficam, só deixam de pertencer a ele. */
  async remove(db: SQLiteDatabase, id: string): Promise<void> {
    await db.withTransactionAsync(async () => {
      await db.runAsync('UPDATE transactions SET event_id = NULL WHERE event_id = ?', [id]);
      await db.runAsync('DELETE FROM spending_events WHERE id = ?', [id]);
    });
  },

  /** Junta ao evento os gastos variáveis das datas dele que não pertencem a nenhum. Devolve quantos. */
  async linkByDates(db: SQLiteDatabase, event: SpendingEvent): Promise<number> {
    const result = await db.runAsync(
      `UPDATE transactions SET event_id = ?
       WHERE event_id IS NULL AND classification = 'despesa_variavel' AND substr(date, 1, 10) BETWEEN ? AND ?`,
      [event.id, event.startDate, event.endDate]
    );
    return result.changes;
  },

  /** Restauração de backup, dentro da transação de quem chama. */
  async restoreWithinTransaction(db: SQLiteDatabase, events: SpendingEvent[]): Promise<void> {
    for (const e of events) {
      if (!e?.id || !e.name || !ISO_DAY.test(e.startDate) || !ISO_DAY.test(e.endDate)) continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO spending_events (id, name, start_date, end_date, budget, color, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [e.id, e.name, e.startDate, e.endDate, Number.isFinite(e.budget) ? e.budget : null, e.color || '#06B6D4', e.createdAt || Date.now()]
      );
    }
  },
};
