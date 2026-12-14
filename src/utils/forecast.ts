import { CreditCard, FixedExpense, InvoicePayment, Transaction } from '../types';
import { getCardInvoiceState, isCreditMethodName } from './billing';
import { fromCents, toCents } from './currencyMath';
import { getDaysLeftInMonth } from './formatters';
import { getPendingFixedTotalInMonth } from './recurrence';

/** Projeção de fechamento do mês corrente (valores em reais). */
export interface MonthForecast {
  monthKey: string;
  daysElapsed: number;
  /** Dias restantes contando hoje (mesma conta de "Para gastar hoje") */
  daysLeft: number;
  /** Poucos dias de histórico: o ritmo ainda oscila muito */
  isPreliminary: boolean;

  // ─── Competência (receitas − despesas do mês) ────────────────────────────
  income: number;
  expenseSoFar: number;
  /** Ritmo médio diário dos gastos variáveis até hoje */
  dailyVariablePace: number;
  /** Variáveis que ainda devem acontecer até o fim do mês, no ritmo atual */
  projectedVariableRest: number;
  /** Despesas fixas do mês ainda não lançadas */
  pendingFixed: number;
  projectedExpense: number;
  /** Receitas − despesas previstas no fim do mês */
  projectedResult: number;

  // ─── Teto (soma dos tetos das categorias de despesa) ─────────────────────
  budgetTotal: number;
  /** Quanto as despesas previstas passam da soma dos tetos (0 = dentro) */
  budgetOverrun: number;

  // ─── Caixa (dinheiro nas contas) ─────────────────────────────────────────
  hasBalances: boolean;
  cashNow: number;
  /** Faturas (fechadas ou abertas) que vencem até o fim do mês */
  invoicesDue: number;
  /** Saldo previsto nas contas no último dia do mês */
  projectedCash: number;

  /** Riscos que merecem aviso */
  risks: ('negative_result' | 'budget_overrun' | 'negative_cash')[];
}

export interface ForecastInput {
  today: Date;
  transactions: Transaction[];
  fixedExpenses: FixedExpense[];
  creditCards: CreditCard[];
  invoicePayments: InvoicePayment[];
  /** Saldos das contas ativas que não são investimento */
  accountBalances: number[];
  /** Tetos das categorias de despesa ativas */
  budgetLimits: number[];
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Previsão de fim de mês:
 * - competência: receitas do mês − (despesas até hoje + ritmo dos variáveis × dias restantes + fixas pendentes);
 * - caixa: saldo de hoje − variáveis previstos pagos em conta − fixas pendentes − faturas que vencem no mês.
 * Compras no crédito entram na competência quando acontecem e no caixa só pela fatura.
 */
export function computeMonthForecast(input: ForecastInput): MonthForecast {
  const { today } = input;
  const year = today.getFullYear();
  const month = today.getMonth();
  const monthKey = `${year}-${pad(month + 1)}`;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysElapsed = today.getDate();
  const daysLeft = getDaysLeftInMonth(today);
  const todayKey = `${monthKey}-${pad(daysElapsed)}`;
  const monthEnd = `${monthKey}-${pad(daysInMonth)}`;

  let incomeC = 0;
  let expenseC = 0;
  let variableC = 0;
  let variableCashC = 0;
  let variableTodayC = 0;
  let variableCashTodayC = 0;

  for (const tx of input.transactions) {
    if (!tx.date.startsWith(monthKey)) continue;
    const cents = toCents(tx.amount);
    if (tx.classification === 'receita') incomeC += cents;
    if (tx.classification === 'despesa_fixa' || tx.classification === 'despesa_variavel') {
      expenseC += cents;
    }
    if (tx.classification === 'despesa_variavel') {
      variableC += cents;
      const onCredit = Boolean(tx.creditCardId) || isCreditMethodName(tx.paymentMethodName);
      if (!onCredit) variableCashC += cents;
      if (tx.date.startsWith(todayKey)) {
        variableTodayC += cents;
        if (!onCredit) variableCashTodayC += cents;
      }
    }
  }

  // Cobranças do mês ainda não lançadas, pela frequência real (semanal cobra várias vezes; trimestral pode não cobrar)
  const pendingFixedC = toCents(
    getPendingFixedTotalInMonth(input.fixedExpenses, monthKey, input.transactions)
  );

  const paceC = variableC / Math.max(1, daysElapsed);
  const cashPaceC = variableCashC / Math.max(1, daysElapsed);
  // Hoje + dias seguintes no ritmo atual, descontando o que já foi gasto hoje
  const projectedVariableRestC = Math.max(0, Math.round(paceC * daysLeft) - variableTodayC);
  const projectedCashVariableC = Math.max(0, Math.round(cashPaceC * daysLeft) - variableCashTodayC);
  const projectedExpenseC = expenseC + projectedVariableRestC + pendingFixedC;
  const projectedResultC = incomeC - projectedExpenseC;

  let invoicesDueC = 0;
  input.creditCards
    .filter((c) => c.isActive)
    .forEach((card, index) => {
      const state = getCardInvoiceState(
        card,
        input.transactions,
        input.invoicePayments,
        index === 0,
        today
      );
      for (const info of [state.closed, state.open]) {
        if (info && info.remaining > 0 && info.cycle.dueDate <= monthEnd) {
          invoicesDueC += toCents(info.remaining);
        }
      }
    });

  const cashNowC = input.accountBalances.reduce((sum, b) => sum + toCents(b), 0);
  const hasBalances = input.accountBalances.some((b) => toCents(b) !== 0);
  const projectedCashC =
    cashNowC - projectedCashVariableC - pendingFixedC - invoicesDueC;

  const budgetTotalC = input.budgetLimits.reduce((sum, l) => sum + toCents(l), 0);
  const budgetOverrunC = budgetTotalC > 0 ? Math.max(0, projectedExpenseC - budgetTotalC) : 0;

  const risks: MonthForecast['risks'] = [];
  // Sem nenhuma receita no mês, "resultado negativo" só assusta: espera a renda entrar
  if (incomeC > 0 && projectedResultC < 0) risks.push('negative_result');
  if (budgetOverrunC > 0) risks.push('budget_overrun');
  if (hasBalances && projectedCashC < 0) risks.push('negative_cash');

  return {
    monthKey,
    daysElapsed,
    daysLeft,
    isPreliminary: daysElapsed < 5,
    income: fromCents(incomeC),
    expenseSoFar: fromCents(expenseC),
    dailyVariablePace: fromCents(Math.round(paceC)),
    projectedVariableRest: fromCents(projectedVariableRestC),
    pendingFixed: fromCents(pendingFixedC),
    projectedExpense: fromCents(projectedExpenseC),
    projectedResult: fromCents(projectedResultC),
    budgetTotal: fromCents(budgetTotalC),
    budgetOverrun: fromCents(budgetOverrunC),
    hasBalances,
    cashNow: fromCents(cashNowC),
    invoicesDue: fromCents(invoicesDueC),
    projectedCash: fromCents(projectedCashC),
    risks,
  };
}
