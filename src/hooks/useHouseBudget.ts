import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { AppSettingsRepository, HouseBudgetInput, HouseBudgetRepository } from '../db/repositories';
import { computeHouseBudget, HouseBudget } from '../domain/household';
import { getTodayDateString } from '../utils/formatters';

/**
 * Orçamento da casa no mês: tetos combinados (iguais nos dois aparelhos) e quanto já foi.
 * Relido quando os dados recarregam (ex.: depois de sincronizar).
 */
export function useHouseBudget(monthKey: string) {
  const { db } = useDatabase();
  const { transactions, transactionsVersion } = useFinancial();
  const [budgets, setBudgets] = useState<HouseBudget[]>([]);

  const reload = useCallback(async () => {
    if (db) setBudgets(await HouseBudgetRepository.getAll(db));
  }, [db]);

  useEffect(() => {
    let alive = true;
    if (!db) return;
    HouseBudgetRepository.getAll(db)
      .then((list) => {
        if (alive) setBudgets(list);
      })
      .catch((err) => console.warn('[Casa] falha ao ler o orçamento', err));
    return () => {
      alive = false;
    };
  }, [db, transactionsVersion]);

  const today = getTodayDateString();
  const status = useMemo(
    () => computeHouseBudget({ budgets, transactions, monthKey, today }),
    [budgets, transactions, monthKey, today]
  );

  const change = useCallback(
    async (action: (database: NonNullable<typeof db>) => Promise<void>) => {
      if (!db) throw new Error('O banco ainda está abrindo. Tente de novo.');
      await action(db);
      await AppSettingsRepository.set(db, 'pending_couple_sync', '1');
      await reload();
    },
    [db, reload]
  );
  const save = useCallback((input: HouseBudgetInput) => change((d) => HouseBudgetRepository.save(d, input)), [change]);
  const remove = useCallback((key: string) => change((d) => HouseBudgetRepository.remove(d, key)), [change]);

  return { budgets, status, save, remove };
}

export type HouseBudgetController = ReturnType<typeof useHouseBudget>;
