import { useMemo } from 'react';
import { useFinancial } from '../context/FinancialContext';
import {
  buildCashFlowEvents,
  CashFlowEvent,
  CashFlowProjection,
  detectRecurringIncomes,
  projectCashFlow,
} from '../domain/cashflow/projectCashFlow';
import { toCents } from '../utils/currencyMath';
import { getTodayDateString } from '../utils/formatters';

export const CASH_FLOW_DAYS = 60;

export interface CashFlowData extends CashFlowProjection {
  startBalanceCents: number;
  /** Sem saldo cadastrado em nenhuma conta a projeção não diz nada: o card some. */
  hasBalances: boolean;
  events: CashFlowEvent[];
}

/** Saldo das contas (sem investimentos) dia a dia nos próximos 60 dias. */
export function useCashFlowProjection(): CashFlowData {
  const { transactions, fixedExpenses, creditCards, invoicePayments, accounts } = useFinancial();
  const today = getTodayDateString();

  return useMemo(() => {
    const [y, m, d] = today.split('-').map(Number);
    const end = new Date(y, m - 1, d + CASH_FLOW_DAYS - 1);
    const to = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
    const liquid = accounts.filter((a) => a.isActive && a.type !== 'investment');
    const startBalanceCents = liquid.reduce((sum, a) => sum + toCents(a.balance), 0);
    const hasBalances = liquid.some((a) => toCents(a.balance) !== 0);
    const events = [
      ...buildCashFlowEvents({ today, to, fixedExpenses, transactions, creditCards, invoicePayments }),
      ...detectRecurringIncomes(transactions, today, to),
    ].sort((a, b) => a.date.localeCompare(b.date));
    return { ...projectCashFlow(startBalanceCents, today, CASH_FLOW_DAYS, events), startBalanceCents, hasBalances, events };
  }, [transactions, fixedExpenses, creditCards, invoicePayments, accounts, today]);
}
