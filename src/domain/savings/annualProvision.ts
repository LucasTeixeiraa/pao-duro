/**
 * Despesas anuais provisionadas (IPVA, IPTU, seguro…), em funções puras.
 * Uma caixinha vinculada a uma fixa de intervalo longo junta, mês a mês, o
 * valor da próxima cobrança. A parcela do mês alimenta o aporte programado
 * (#24): o app lembra e deixa o Guardar preenchido, mas nunca move sozinho.
 */
import { FixedExpense, SavingsGoal, Transaction } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { monthKeyOfDate } from '../../utils/formatters';
import { getIntervalMonths, getLaunchedFixedDates, getPendingDueDates } from '../../utils/recurrence';
import { contributedCents } from './scheduledContribution';

/** Só vale a pena provisionar cobranças a cada 6 meses ou mais. */
export const MIN_PROVISION_INTERVAL_MONTHS = 6;

export interface ProvisionPlan {
  /** Próxima cobrança ainda não lançada ('YYYY-MM-DD') */
  dueDate: string;
  /** Valor da cobrança */
  target: number;
  /** Saldo atual da caixinha */
  saved: number;
  /** Meses até a cobrança, contando o atual */
  monthsLeft: number;
  /** Parcela do mês (calculada sobre o saldo do início do mês) */
  monthly: number;
  /** Quanto ainda falta para a cobrança (nunca negativo) */
  missing: number;
  /** A caixinha já tem o valor da cobrança */
  isCovered: boolean;
}

export const canProvision = (fixed: Pick<FixedExpense, 'recurrence' | 'customIntervalMonths'>): boolean =>
  (getIntervalMonths(fixed) ?? 0) >= MIN_PROVISION_INTERVAL_MONTHS;

const monthIndex = (date: string): number => {
  const [y, m] = date.split('-').map(Number);
  return y * 12 + (m - 1);
};

/**
 * Plano da provisão em `today` ('YYYY-MM-DD'); null quando a fixa está pausada,
 * não é de intervalo longo ou não tem próxima cobrança.
 */
export function getProvisionPlan(
  fixed: FixedExpense,
  goal: SavingsGoal,
  transactions: Transaction[],
  today: string
): ProvisionPlan | null {
  if (!fixed.active || !canProvision(fixed)) return null;
  const monthKey = monthKeyOfDate(today);
  const [y] = monthKey.split('-').map(Number);
  const launched = getLaunchedFixedDates(transactions);
  // A partir do dia 1º: a cobrança deste mês, se ainda não lançada, continua sendo a meta
  const dueDate = getPendingDueDates(fixed, `${monthKey}-01`, `${y + 3}${monthKey.slice(4)}-31`, launched)[0];
  if (!dueDate) return null;

  const target = toCents(fixed.amount);
  const saved = toCents(goal.currentAmount);
  const monthsLeft = monthIndex(dueDate) - monthIndex(monthKey) + 1;
  // O que entrou neste mês não reduz a parcela do próprio mês
  const savedAtMonthStart = Math.max(0, saved - contributedCents(goal.id, transactions, monthKey));
  const monthly = Math.ceil(Math.max(0, target - savedAtMonthStart) / monthsLeft);
  const missing = Math.max(0, target - saved);
  return {
    dueDate,
    target: fromCents(target),
    saved: fromCents(saved),
    monthsLeft,
    monthly: fromCents(monthly),
    missing: fromCents(missing),
    isCovered: missing === 0,
  };
}

/**
 * Caixinhas com o aporte do mês já resolvido: nas provisionadas, `autoAmount`
 * vira a parcela calculada (sem a fixa, fica sem aporte). As demais não mudam.
 */
export function resolveProvisionedGoals(
  goals: SavingsGoal[],
  fixedExpenses: FixedExpense[],
  transactions: Transaction[],
  today: string
): SavingsGoal[] {
  return goals.map((g) => {
    if (!g.provisionFixedId) return g;
    const fixed = fixedExpenses.find((f) => f.id === g.provisionFixedId);
    const plan = fixed ? getProvisionPlan(fixed, g, transactions, today) : null;
    return { ...g, autoAmount: plan ? plan.monthly : undefined };
  });
}

/**
 * Depois de lançar a cobrança de uma fixa provisionada: qual caixinha resgatar e
 * quanto (o valor lançado, limitado ao saldo). null sem caixinha ou sem saldo.
 */
export function pickProvisionWithdrawal(
  fixedId: string,
  amountCents: number,
  goals: SavingsGoal[]
): { goalId: string; cents: number } | null {
  const goal = goals.find((g) => g.provisionFixedId === fixedId && g.currentAmount > 0);
  if (!goal) return null;
  const cents = Math.min(amountCents, toCents(goal.currentAmount));
  return cents > 0 ? { goalId: goal.id, cents } : null;
}
