import { useMemo } from 'react';
import { useFinancial } from '../context/FinancialContext';
import { detectFixedCandidates, detectFixedPriceIncreases } from '../domain/commitments/detectFixed';
import { getOpenInstallments } from '../domain/commitments/openInstallments';
import { getTodayDateString } from '../utils/formatters';

/** Fixas detectadas no histórico e aumentos de preço das fixas cadastradas. */
export function useFixedInsights() {
  const { transactions, fixedExpenses } = useFinancial();
  return useMemo(() => {
    const today = getTodayDateString();
    return {
      candidates: detectFixedCandidates(transactions, fixedExpenses, today),
      increases: detectFixedPriceIncreases(transactions, fixedExpenses),
    };
  }, [transactions, fixedExpenses]);
}

/** Parcelas que ainda vão vencer, por mês de fatura. */
export function useOpenInstallments() {
  const { transactions, creditCards } = useFinancial();
  return useMemo(
    () => getOpenInstallments(transactions, creditCards, getTodayDateString()),
    [transactions, creditCards]
  );
}
