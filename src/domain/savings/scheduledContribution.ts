/**
 * Aporte programado nas caixinhas ("pague-se primeiro"), em funções puras.
 * Nada aqui move dinheiro: o app só lembra e sugere; o usuário sempre confirma
 * no Guardar, que grava uma transferência `bank_to_vault`.
 */
import { SavingsGoal, Transaction } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { getLocalDateISO, monthKeyOfDate } from '../../utils/formatters';
import { normalizeText } from '../../utils/text';

export const CONTRIBUTION_REMINDER_TIME = { hour: 9, minute: 30 } as const;

export interface ContributionStatus {
  /** Quanto guardar no mês (o valor programado, limitado ao que falta para a meta) */
  planned: number;
  /** Já guardado nesta caixinha no mês */
  contributed: number;
  /** Quanto ainda falta guardar no mês (nunca negativo) */
  remaining: number;
  /** Dia do aporte no mês ('YYYY-MM-DD') */
  dueDate: string;
  /** Chegou o dia e ainda falta guardar */
  isDue: boolean;
}

export interface ContributionReminder {
  kind: 'contribution';
  id: string;
  goalId: string;
  title: string;
  dueDate: string;
  fireDate: string;
  hour: number;
  minute: number;
}

const hasSchedule = (g: SavingsGoal): boolean =>
  !(g.isCompleted && g.targetAmount > 0) && (g.autoAmount ?? 0) > 0 && (g.autoDay ?? 0) >= 1;

/** Dia do aporte no mês `monthKey` ('YYYY-MM'); dia 31 em fevereiro vira o último dia. */
export function contributionDueDate(day: number, monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const d = Math.min(Math.max(1, Math.trunc(day)), last);
  return `${monthKey}-${String(d).padStart(2, '0')}`;
}

const nextMonthKey = (monthKey: string): string => {
  const [y, m] = monthKey.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};

/** Soma, em centavos, o que entrou na caixinha no mês (só aportes, não resgates). */
export function contributedCents(goalId: string, transactions: Transaction[], monthKey: string): number {
  let cents = 0;
  for (const t of transactions) {
    if (t.savingsGoalId !== goalId || t.transferType !== 'bank_to_vault') continue;
    if (monthKeyOfDate(t.date) !== monthKey) continue;
    cents += toCents(t.amount);
  }
  return cents;
}

/** Situação do aporte do mês de `today`; null quando a caixinha não tem aporte programado. */
export function getContributionStatus(
  goal: SavingsGoal,
  transactions: Transaction[],
  today: string
): ContributionStatus | null {
  if (!hasSchedule(goal)) return null;
  const monthKey = monthKeyOfDate(today);
  const dueDate = contributionDueDate(goal.autoDay!, monthKey);
  const contributed = contributedCents(goal.id, transactions, monthKey);
  const auto = toCents(goal.autoAmount!);
  // Com meta, nunca pede além dela. O que já entrou no mês também já está em
  // currentAmount, por isso o teto soma o contribuído (vale para o mês inteiro).
  const planned =
    goal.targetAmount > 0
      ? Math.min(auto, Math.max(0, toCents(goal.targetAmount) - toCents(goal.currentAmount)) + contributed)
      : auto;
  const remaining = Math.max(0, planned - contributed);
  return {
    planned: fromCents(planned),
    contributed: fromCents(contributed),
    remaining: fromCents(remaining),
    dueDate,
    isDue: remaining > 0 && today.slice(0, 10) >= dueDate,
  };
}

/**
 * Um aviso por caixinha programada: o deste mês, se ainda falta guardar e o
 * horário não passou; senão, o do mês seguinte.
 */
export function planContributionReminders(
  goals: SavingsGoal[],
  transactions: Transaction[],
  now: Date
): ContributionReminder[] {
  const today = getLocalDateISO(now);
  const out: ContributionReminder[] = [];
  for (const g of goals) {
    const status = getContributionStatus(g, transactions, today);
    if (!status) continue;
    const [y, m, d] = status.dueDate.split('-').map(Number);
    const fire = new Date(y, m - 1, d, CONTRIBUTION_REMINDER_TIME.hour, CONTRIBUTION_REMINDER_TIME.minute);
    const dueDate =
      status.remaining > 0 && fire > now
        ? status.dueDate
        : contributionDueDate(g.autoDay!, nextMonthKey(monthKeyOfDate(today)));
    out.push({
      kind: 'contribution',
      id: `contribution:${g.id}:${dueDate}`,
      goalId: g.id,
      title: g.name,
      dueDate,
      fireDate: dueDate,
      ...CONTRIBUTION_REMINDER_TIME,
    });
  }
  return out;
}

/** Receita da categoria de salário (id padrão ou nome começando por "Salário"). */
export function isSalaryIncome(t: Transaction): boolean {
  if (t.classification !== 'receita') return false;
  return t.categoryId === 'cat-salario' || normalizeText(t.categoryName).startsWith('salario');
}

export interface ContributionSuggestion {
  goal: SavingsGoal;
  remaining: number;
}

/**
 * Depois de lançar o salário: as caixinhas programadas que ainda faltam no mês
 * dele, mesmo antes do dia marcado. É só sugestão; nada é movido sozinho.
 */
export function suggestContributionsAfterIncome(
  income: Transaction,
  goals: SavingsGoal[],
  transactions: Transaction[]
): ContributionSuggestion[] {
  if (!isSalaryIncome(income)) return [];
  const out: ContributionSuggestion[] = [];
  for (const g of goals) {
    const status = getContributionStatus(g, transactions, income.date.slice(0, 10));
    if (status && status.remaining > 0) out.push({ goal: g, remaining: status.remaining });
  }
  return out;
}
