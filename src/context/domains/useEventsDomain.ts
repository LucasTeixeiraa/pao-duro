import { useCallback, useState } from 'react';
import { SQLiteDatabase } from 'expo-sqlite';
import { EventInput, EventRepository } from '../../db/repositories/EventRepository';
import { SpendingEvent } from '../../domain/events/events';

/** Viagens e eventos (v24). Só deste aparelho: não vão na sincronização do casal. */
export function useEventsDomain(db: SQLiteDatabase | null, onAfterMutation: () => void | Promise<void>) {
  const [events, setEvents] = useState<SpendingEvent[]>([]);

  const reloadEvents = useCallback(async (): Promise<void> => {
    if (!db) return;
    setEvents(await EventRepository.getAll(db));
  }, [db]);

  const saveEvent = useCallback(
    async (input: EventInput): Promise<SpendingEvent> => {
      if (!db) throw new Error('Database not ready');
      const saved = await EventRepository.save(db, input);
      await reloadEvents();
      return saved;
    },
    [db, reloadEvents]
  );

  /** Os lançamentos ficam; só deixam de pertencer ao evento. */
  const deleteEvent = useCallback(
    async (id: string): Promise<void> => {
      if (!db) throw new Error('Database not ready');
      await EventRepository.remove(db, id);
      await reloadEvents();
      await onAfterMutation();
    },
    [db, reloadEvents, onAfterMutation]
  );

  const linkEventTransactions = useCallback(
    async (event: SpendingEvent): Promise<number> => {
      if (!db) throw new Error('Database not ready');
      const linked = await EventRepository.linkByDates(db, event);
      await onAfterMutation();
      return linked;
    },
    [db, onAfterMutation]
  );

  return { events, reloadEvents, saveEvent, deleteEvent, linkEventTransactions };
}
