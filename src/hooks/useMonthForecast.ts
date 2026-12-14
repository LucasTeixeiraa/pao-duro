import { useMemo } from 'react';
import { useFinancial } from '../context/FinancialContext';
import { computeMonthForecast, MonthForecast } from '../utils/forecast';
import { getTodayDateString } from '../utils/formatters';

/** Previsão de fechamento do mês corrente (independe do período escolhido no Início). */
export function useMonthForecast(): MonthForecast {
  const { transactions, fixedExpenses, creditCards, invoicePayments, accounts, categories } =
    useFinancial();
  // Data do dia (string): recalcula também na virada do dia
  const today = getTodayDateString();

  return useMemo(
    () =>
      computeMonthForecast({
        today: new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10))),
        transactions,
        fixedExpenses,
        creditCards,
        invoicePayments,
        accountBalances: accounts
          .filter((a) => a.isActive && a.type !== 'investment')
          .map((a) => a.balance),
        budgetLimits: categories
          .filter((c) => c.classification !== 'receita' && (c.budgetLimit ?? 0) > 0)
          .map((c) => c.budgetLimit ?? 0),
      }),
    [transactions, fixedExpenses, creditCards, invoicePayments, accounts, categories, today]
  );
}
