import { useCallback, useRef, useState } from 'react';
import { SQLiteDatabase } from 'expo-sqlite';
import { isCoupleLinked } from '../../db/coupleLink';
import { ClosureRepository } from '../../db/repositories/ClosureRepository';
import { SharedExpenseRepository } from '../../db/repositories/SharedExpenseRepository';
import { TransactionRepository } from '../../db/repositories/TransactionRepository';
import {
  Closure,
  ClosureDivergence,
  ClosureScope,
  MonthCloseSummary,
  SettlementPreview,
} from '../../domain/closures';
import { AppSettingsRepository } from '../../db/repositories/AppSettingsRepository';
import { HouseholdRepository } from '../../db/repositories/HouseholdRepository';
import { DEFAULT_HOUSEHOLD, Household, HouseholdEarner, HouseholdMode } from '../../domain/household';
import { SplitRuleInput, SplitRuleRepository } from '../../db/repositories/SplitRuleRepository';
import { CoupleSplitRule } from '../../domain/splitRules';
import {
  CoupleSettlement,
  SharedExpenseSummary,
  Transaction,
} from '../../types';

export function useSharedExpensesDomain(
  db: SQLiteDatabase | null,
  getActiveMonthKey: () => string,
  onAfterMutation?: () => void | Promise<void>
) {
  const [sharedSummary, setSharedSummary] = useState<SharedExpenseSummary | null>(null);
  // Guarda de request-ID: trocar de mês rápido não deixa um resumo antigo sobrescrever o novo
  const summaryRequest = useRef(0);
  const [dashboardCostMode, setDashboardCostMode] = useState<'cash' | 'real_cost'>('cash');
  // Conta compartilhada ativa = dois apps pareados. Sem ela, não existe rateio.
  const [isSharedAccountActive, setIsSharedAccountActive] = useState(false);
  // Como a casa funciona (v23): sem pareamento vale sempre o padrão
  const [household, setHousehold] = useState<Household>(DEFAULT_HOUSEHOLD);

  // Regras de divisão (v14): cada aparelho tem as suas
  const [splitRules, setSplitRules] = useState<CoupleSplitRule[]>([]);

  const reloadSplitRules = useCallback(async (): Promise<void> => {
    if (!db) return;
    setSplitRules(await SplitRuleRepository.getAll(db));
  }, [db]);

  const saveSplitRule = useCallback(
    async (input: SplitRuleInput): Promise<CoupleSplitRule> => {
      if (!db) throw new Error('Database not ready');
      const saved = await SplitRuleRepository.upsert(db, input);
      await reloadSplitRules();
      return saved;
    },
    [db, reloadSplitRules]
  );

  const deleteSplitRule = useCallback(
    async (id: string): Promise<void> => {
      if (!db) throw new Error('Database not ready');
      await SplitRuleRepository.remove(db, id);
      await reloadSplitRules();
    },
    [db, reloadSplitRules]
  );

  const refreshSharedAccountStatus = useCallback(async (): Promise<boolean> => {
    if (!db) return false;
    const [linked, house] = await Promise.all([isCoupleLinked(db), HouseholdRepository.get(db)]);
    setIsSharedAccountActive(linked);
    // Mesma referência enquanto nada muda: não recalcula as telas a cada leitura
    setHousehold((prev) => (JSON.stringify(prev) === JSON.stringify(house) ? prev : house));
    return linked;
  }, [db]);

  const isSingleIncome = isSharedAccountActive && household.mode === 'single_income';

  /** Troca o modo da casa; o outro aparelho recebe na próxima sincronização. */
  const setHouseholdMode = useCallback(
    async (mode: HouseholdMode, earner: HouseholdEarner): Promise<void> => {
      if (!db) throw new Error('Database not ready');
      await HouseholdRepository.setMode(db, mode, earner);
      await AppSettingsRepository.set(db, 'pending_couple_sync', '1');
      await refreshSharedAccountStatus();
    },
    [db, refreshSharedAccountStatus]
  );

  /** Conta que paga os gastos da casa lançados pela outra pessoa (só deste aparelho). */
  const setHouseAccount = useCallback(
    async (accountId: string, options: { linkPending: boolean }): Promise<void> => {
      if (!db) throw new Error('Database not ready');
      await HouseholdRepository.setHouseAccount(db, accountId, options);
      await refreshSharedAccountStatus();
      if (onAfterMutation) await onAfterMutation();
    },
    [db, refreshSharedAccountStatus, onAfterMutation]
  );

  /** Percentuais sugeridos (ponderados pela renda) para pré-preencher um lançamento rateado. */
  const getSplitDefaults = useCallback(
    async (monthKey?: string) => {
      if (!db) throw new Error('Database not ready');
      return SharedExpenseRepository.getSplitDefaults(db, monthKey || getActiveMonthKey());
    },
    [db, getActiveMonthKey]
  );

  const loadSharedSummary = useCallback(
    async (monthKey?: string): Promise<SharedExpenseSummary> => {
      const targetMonth = monthKey || getActiveMonthKey();
      if (!db) {
        throw new Error('Database not ready');
      }
      const requestId = ++summaryRequest.current;
      const [summary] = await Promise.all([
        SharedExpenseRepository.getSharedSummary(db, targetMonth),
        refreshSharedAccountStatus(),
      ]);
      if (requestId === summaryRequest.current) setSharedSummary(summary);
      return summary;
    },
    [db, getActiveMonthKey, refreshSharedAccountStatus]
  );

  const updateCoupleSettlement = useCallback(
    async (
      monthKey: string,
      params: {
        myOverrideIncome?: number | null;
        partnerIncome?: number;
        myWeightPct?: number;
        partnerWeightPct?: number;
        isManualWeight?: boolean;
      }
    ): Promise<CoupleSettlement> => {
      if (!db) throw new Error('Database not ready');
      const updated = await SharedExpenseRepository.updateSettlementWeights(
        db,
        monthKey,
        params
      );
      await loadSharedSummary(monthKey);
      if (onAfterMutation) void onAfterMutation();
      return updated;
    },
    [db, loadSharedSummary, onAfterMutation]
  );

  const settleCoupleMonth = useCallback(
    async (
      monthKey: string,
      accountId: string,
      options?: { date?: string; note?: string }
    ): Promise<{
      settlement: CoupleSettlement;
      transaction: Transaction | null;
    }> => {
      if (!db) throw new Error('Database not ready');
      const res = await SharedExpenseRepository.settleMonth(
        db,
        monthKey,
        accountId,
        options
      );
      await loadSharedSummary(monthKey);
      if (onAfterMutation) void onAfterMutation();
      return res;
    },
    [db, loadSharedSummary, onAfterMutation]
  );

  const reopenCoupleMonth = useCallback(
    async (monthKey: string): Promise<CoupleSettlement> => {
      if (!db) throw new Error('Database not ready');
      const res = await SharedExpenseRepository.reopenMonth(db, monthKey);
      await loadSharedSummary(monthKey);
      if (onAfterMutation) void onAfterMutation();
      return res;
    },
    [db, loadSharedSummary, onAfterMutation]
  );

  // Lotes de fechamento (v15): acertos do casal e fechamentos do mês
  const [closures, setClosures] = useState<Closure[]>([]);
  const [closureDivergences, setClosureDivergences] = useState<ClosureDivergence[]>([]);

  const reloadClosures = useCallback(async (): Promise<Closure[]> => {
    if (!db) return [];
    const [all, divergences] = await Promise.all([
      ClosureRepository.getAll(db),
      ClosureRepository.getDivergences(db),
    ]);
    setClosures(all);
    setClosureDivergences(divergences);
    return all;
  }, [db]);

  /** Recarrega tudo que um lote muda: lotes, resumo do mês e saldos/lançamentos. */
  const afterClosureChange = useCallback(async () => {
    await reloadClosures();
    await loadSharedSummary().catch(() => undefined);
    if (onAfterMutation) await onAfterMutation();
  }, [reloadClosures, loadSharedSummary, onAfterMutation]);

  const getOpenSharedTransactions = useCallback(async (): Promise<Transaction[]> => {
    if (!db) return [];
    return TransactionRepository.getOpenShared(db);
  }, [db]);

  const confirmCoupleClosure = useCallback(
    async (input: {
      scope: ClosureScope;
      preview: SettlementPreview;
      accountId?: string;
      date: string;
      note?: string;
    }): Promise<Closure> => {
      if (!db) throw new Error('Database not ready');
      const closure = await ClosureRepository.confirmCoupleSettlement(db, input);
      await afterClosureChange();
      return closure;
    },
    [db, afterClosureChange]
  );

  const revertClosure = useCallback(
    async (id: string): Promise<void> => {
      if (!db) throw new Error('Database not ready');
      await ClosureRepository.revert(db, id);
      await afterClosureChange();
    },
    [db, afterClosureChange]
  );

  const registerMyClosureSide = useCallback(
    async (id: string, input: { accountId: string; date: string }): Promise<Closure> => {
      if (!db) throw new Error('Database not ready');
      const closure = await ClosureRepository.registerMySide(db, id, input);
      await afterClosureChange();
      return closure;
    },
    [db, afterClosureChange]
  );

  const unregisterMyClosureSide = useCallback(
    async (id: string): Promise<void> => {
      if (!db) throw new Error('Database not ready');
      await ClosureRepository.unregisterMySide(db, id);
      await afterClosureChange();
    },
    [db, afterClosureChange]
  );

  const confirmMonthClose = useCallback(
    async (input: { monthKey: string; summary: MonthCloseSummary }): Promise<Closure> => {
      if (!db) throw new Error('Database not ready');
      const closure = await ClosureRepository.confirmMonthClose(db, input);
      await afterClosureChange();
      return closure;
    },
    [db, afterClosureChange]
  );

  return {
    closures,
    closureDivergences,
    reloadClosures,
    getOpenSharedTransactions,
    confirmCoupleClosure,
    revertClosure,
    registerMyClosureSide,
    unregisterMyClosureSide,
    confirmMonthClose,
    sharedSummary,
    setSharedSummary,
    // Com uma renda só não há "minha parte": todo gasto da casa conta inteiro
    dashboardCostMode: isSingleIncome ? ('cash' as const) : dashboardCostMode,
    setDashboardCostMode,
    isSharedAccountActive,
    household,
    isSingleIncome,
    setHouseholdMode,
    setHouseAccount,
    refreshSharedAccountStatus,
    getSplitDefaults,
    loadSharedSummary,
    updateCoupleSettlement,
    settleCoupleMonth,
    reopenCoupleMonth,
    splitRules,
    reloadSplitRules,
    saveSplitRule,
    deleteSplitRule,
  };
}
