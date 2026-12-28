import { useMemo } from 'react';
import { useFinancial } from '../context/FinancialContext';
import { shiftMonth } from '../domain/analysis/months';
import { AnalysisTx, toAnalysisTxs } from '../domain/analysis/types';
import { getCurrentMonthKey } from '../utils/formatters';

export interface AnalysisSource {
  txs: AnalysisTx[];
  /** Mês em análise ("AAAA-MM") */
  monthKey: string;
  /** Último mês já encerrado até o mês em análise: base das médias */
  lastCompleteMonth: string;
}

/** Lançamentos prontos para as análises, na visão (total ou "Sua parte") escolhida no Início. */
export function useAnalysis(monthKey: string): AnalysisSource {
  const { transactions, isSharedAccountActive, dashboardCostMode, sharedSummary } = useFinancial();
  const myWeightPct =
    isSharedAccountActive && dashboardCostMode === 'real_cost' && sharedSummary
      ? sharedSummary.settlement.myWeightPct
      : null;
  const txs = useMemo(() => toAnalysisTxs(transactions, myWeightPct), [transactions, myWeightPct]);
  const current = getCurrentMonthKey();
  return { txs, monthKey, lastCompleteMonth: monthKey >= current ? shiftMonth(current, -1) : monthKey };
}
