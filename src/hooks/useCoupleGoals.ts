import { useCallback, useEffect, useState } from 'react';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { AppSettingsRepository, CoupleGoalRepository } from '../db/repositories';
import { CoupleGoal } from '../types';

export interface CoupleGoalInput {
  name: string;
  targetAmount: number;
  targetDate?: string;
  color?: string;
}

/**
 * Metas do casal (A Dois): lista e ações. Cada mudança marca a sincronização do
 * casal como pendente; a lista é relida quando os dados recarregam (ex.: após sincronizar).
 */
export function useCoupleGoals() {
  const { db } = useDatabase();
  const { transactionsVersion } = useFinancial();
  const [goals, setGoals] = useState<CoupleGoal[]>([]);

  const reload = useCallback(async () => {
    if (!db) return;
    setGoals(await CoupleGoalRepository.getAll(db));
  }, [db]);

  useEffect(() => {
    let alive = true;
    if (!db) return;
    CoupleGoalRepository.getAll(db)
      .then((list) => {
        if (alive) setGoals(list);
      })
      .catch((err) => console.warn('[Metas do casal] Falha ao ler as metas', err));
    return () => {
      alive = false;
    };
  }, [db, transactionsVersion]);

  const afterChange = useCallback(async () => {
    if (!db) return;
    await AppSettingsRepository.set(db, 'pending_couple_sync', '1');
    await reload();
  }, [db, reload]);

  const requireDb = useCallback(() => {
    if (!db) throw new Error('Database não inicializado');
    return db;
  }, [db]);

  const createGoal = useCallback(
    async (input: CoupleGoalInput) => {
      await CoupleGoalRepository.insert(requireDb(), input);
      await afterChange();
    },
    [requireDb, afterChange]
  );

  const updateGoal = useCallback(
    async (id: string, input: CoupleGoalInput) => {
      await CoupleGoalRepository.update(requireDb(), id, input);
      await afterChange();
    },
    [requireDb, afterChange]
  );

  const contribute = useCallback(
    async (id: string, amount: number) => {
      await CoupleGoalRepository.addMyContribution(requireDb(), id, amount);
      await afterChange();
    },
    [requireDb, afterChange]
  );

  const deleteGoal = useCallback(
    async (id: string) => {
      await CoupleGoalRepository.softDelete(requireDb(), id);
      await afterChange();
    },
    [requireDb, afterChange]
  );

  return { goals, createGoal, updateGoal, contribute, deleteGoal };
}
