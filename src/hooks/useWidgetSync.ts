import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { areWidgetsAvailable, updateWidgets } from '../../modules/home-widgets';
import { useFinancial } from '../context/FinancialContext';
import { spentByBudget, widgetCards } from '../domain/widgets/widgetBlocks';
import { buildWidgetSnapshot } from '../domain/widgets/widgetSnapshot';
import { getCurrentMonthKey, getTodayDateString } from '../utils/formatters';
import { useHouseBudget } from './useHouseBudget';
import { useUpcomingBills } from './useUpcomingBills';

/** Espera as mudanças assentarem (lançar várias contas seguidas gera uma atualização só). */
const DEBOUNCE_MS = 800;
/** 30 dias à frente do último dia que o retrato cobre */
const BILLS_HORIZON_DAYS = 45;

/**
 * Mantém os widgets da tela inicial em dia: a cada mudança nos dados ou no "ocultar valores" e
 * ao voltar ao app. Montado no layout raiz: continua valendo depois de "Apagar tudo".
 */
export function useWidgetSync(): void {
  const {
    isLoading, dailySafeBudget, isPrivacyMode, transactions, isSharedAccountActive, isSingleIncome, household,
    accounts, savingsGoals, creditCards, invoicePayments, categories, currentMonthSummary,
  } = useFinancial();
  const { budgets } = useHouseBudget(getCurrentMonthKey());
  const bills = useUpcomingBills(BILLS_HORIZON_DAYS);
  const { remainingBudget } = dailySafeBudget;
  const withoutIncome = isSingleIncome && household.earner === 'partner';
  const [tick, setTick] = useState(0);
  // O teto do contexto segue o período do Início; o widget é sempre do mês de hoje
  const month = useMemo(() => {
    const { monthKey, totalIncome, totalExpense } = currentMonthSummary;
    return { monthKey, income: totalIncome, expense: totalExpense, budgets: spentByBudget(categories, transactions, monthKey) };
  }, [currentMonthSummary, categories, transactions]);
  const cards = useMemo(
    () => widgetCards(creditCards, transactions, invoicePayments),
    [creditCards, transactions, invoicePayments]
  );
  /** Atualização esperando o tempo assentar */
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!areWidgetsAvailable) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setTick((t) => t + 1);
      // Salvou e voltou logo para a tela inicial: o Android pausa o timer, então manda agora
      else pending.current?.();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!areWidgetsAvailable || isLoading) return;
    const send = () => {
      pending.current = null;
      clearTimeout(timer);
      try {
        updateWidgets(
          buildWidgetSnapshot({
            today: getTodayDateString(),
            privacy: isPrivacyMode,
            remainingBudget,
            withoutIncome,
            bills,
            house: isSharedAccountActive ? { budgets, transactions } : null,
            accounts,
            vaults: savingsGoals,
            cards,
            month,
          })
        );
      } catch (err) {
        console.warn('[Widgets] falha ao atualizar', err);
      }
    };
    const timer = setTimeout(send, DEBOUNCE_MS);
    pending.current = send;
    return () => clearTimeout(timer);
  }, [
    isLoading, isPrivacyMode, remainingBudget, withoutIncome, bills, isSharedAccountActive, budgets, transactions,
    accounts, savingsGoals, cards, month, tick,
  ]);
}

export const WidgetSync = (): null => {
  useWidgetSync();
  return null;
};
