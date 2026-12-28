import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { NotificationInboxRepository } from '../db/repositories';
import type { InboxItem } from '../domain/notifications/types';
import { emitInboxChanged, onInboxChanged } from './notificationInboxEvents';

/** Último lote aprovado, para o "Desfazer". */
export interface ApprovedBatch {
  id: string;
  count: number;
}

type LinkChoice = { accountId: string } | { creditCardId: string };

/**
 * Estado e ações da tela da fila de notificações. A lista recarrega ao focar a
 * tela e a cada aviso de `notificationInboxEvents`, com guarda de request-ID.
 * Toda ação que cria ou apaga lançamento recarrega o app inteiro (saldos, Extrato).
 */
export function useNotificationInbox() {
  const { db } = useDatabase();
  const { reloadAllData } = useFinancial();
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastBatch, setLastBatch] = useState<ApprovedBatch | null>(null);
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    if (!db) return;
    const id = ++requestId.current;
    try {
      const pending = await NotificationInboxRepository.listPending(db);
      if (id === requestId.current) setItems(pending);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );
  useEffect(() => onInboxChanged(() => void reload()), [reload]);

  const afterChange = useCallback(
    async (ledgerChanged: boolean) => {
      emitInboxChanged();
      if (ledgerChanged) await reloadAllData();
    },
    [reloadAllData]
  );

  const approve = useCallback(
    async (ids: string[], options: { reviewed?: boolean } = {}) => {
      if (!db) return;
      const batchId = await NotificationInboxRepository.approve(db, ids, options);
      setLastBatch({ id: batchId, count: new Set(ids).size });
      await afterChange(true);
    },
    [db, afterChange]
  );

  const undo = useCallback(async () => {
    if (!db || !lastBatch) return;
    await NotificationInboxRepository.undoBatch(db, lastBatch.id);
    setLastBatch(null);
    await afterChange(true);
  }, [db, lastBatch, afterChange]);

  const dismiss = useCallback(
    async (ids: string[]) => {
      if (!db) return;
      await NotificationInboxRepository.dismiss(db, ids);
      await afterChange(false);
    },
    [db, afterChange]
  );

  const setCategory = useCallback(
    async (id: string, categoryId: string, subcategory: string | null) => {
      if (!db) return;
      await NotificationInboxRepository.updateSuggestion(db, id, { categoryId, subcategory });
      await afterChange(false);
    },
    [db, afterChange]
  );

  const setLink = useCallback(
    async (id: string, link: LinkChoice) => {
      if (!db) return;
      await NotificationInboxRepository.updateLink(db, id, link);
      await afterChange(false);
    },
    [db, afterChange]
  );

  const setPaymentMethod = useCallback(
    async (id: string, paymentMethodId: string) => {
      if (!db) return;
      await NotificationInboxRepository.updatePaymentMethod(db, id, paymentMethodId);
      await afterChange(false);
    },
    [db, afterChange]
  );

  const setShared = useCallback(
    async (id: string, shared: boolean) => {
      if (!db) return;
      await NotificationInboxRepository.setShared(db, id, shared);
      await afterChange(false);
    },
    [db, afterChange]
  );

  return {
    items,
    loading,
    lastBatch,
    clearLastBatch: () => setLastBatch(null),
    approve,
    undo,
    dismiss,
    setCategory,
    setLink,
    setPaymentMethod,
    setShared,
  };
}

/** Contador discreto da Home: quantos itens esperam na fila. */
export function usePendingInboxCount(): number {
  const { db, isReady } = useDatabase();
  const [count, setCount] = useState(0);
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    if (!db || !isReady) return;
    const id = ++requestId.current;
    try {
      const n = await NotificationInboxRepository.countPending(db);
      if (id === requestId.current) setCount(n);
    } catch (error) {
      console.warn('[captura] falha ao contar a fila:', error);
    }
  }, [db, isReady]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );
  useEffect(() => onInboxChanged(() => void reload()), [reload]);

  return count;
}
