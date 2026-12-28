import { Transaction } from '../../types';
import { isExpenseClassification } from '../../utils/classification';
import { fromCents, roundTo2Decimals, toCents } from '../../utils/currencyMath';
import { isPaidWithReceivedMoney } from '../household/funding';
import { MonthCloseSummary } from './types';

/** Os 6 passos do fechamento guiado (BACKLOG 27), nesta ordem. */
export type MonthCloseStepId = 'fixed_expenses' | 'invoices' | 'balances' | 'surplus' | 'couple' | 'backup';
export type MonthCloseStepStatus = 'pending' | 'done' | 'skipped' | 'not_applicable';

export interface MonthCloseStep {
  id: MonthCloseStepId;
  status: MonthCloseStepStatus;
}

/** Estado salvo do checklist (marcados à mão e pulados). */
export interface MonthCloseChecklist {
  done?: MonthCloseStepId[];
  skipped?: MonthCloseStepId[];
}

export interface MonthClosePreview {
  summary: MonthCloseSummary;
  steps: MonthCloseStep[];
  /** Nenhum passo pendente */
  allResolved: boolean;
}

export function computeMonthClosePreview(input: {
  monthKey: string;
  /** Data de fechamento do mês ('YYYY-MM-DD'): backup a partir dela conta como feito */
  closeDate: string;
  transactions: Pick<Transaction, 'classification' | 'amount' | 'houseFunding' | 'paidBy'>[];
  pendingFixedCount: number;
  invoicesToPayCount: number;
  isCoupleActive: boolean;
  /** Despesas divididas do mês ainda fora de um acerto */
  coupleOpenItems: number;
  driveConnected: boolean;
  /** 'YYYY-MM-DD' do último backup no Drive */
  lastBackupDay: string | null;
  checklist: MonthCloseChecklist;
}): MonthClosePreview {
  let incomeC = 0;
  let expenseC = 0;
  for (const tx of input.transactions) {
    if (isPaidWithReceivedMoney(tx)) continue;
    if (tx.classification === 'receita') incomeC += toCents(tx.amount);
    else if (isExpenseClassification(tx.classification)) expenseC += toCents(tx.amount);
  }
  const resultC = incomeC - expenseC;
  const summary: MonthCloseSummary = {
    monthKey: input.monthKey,
    income: fromCents(incomeC),
    expense: fromCents(expenseC),
    result: fromCents(resultC),
    savedPct: incomeC > 0 ? roundTo2Decimals((resultC / incomeC) * 100) : 0,
  };

  const done = new Set(input.checklist.done ?? []);
  const skipped = new Set(input.checklist.skipped ?? []);

  // null = não se aplica; true = resolvido pelos dados; false = depende do usuário
  const auto: Record<MonthCloseStepId, boolean | null> = {
    fixed_expenses: input.pendingFixedCount === 0,
    invoices: input.invoicesToPayCount === 0,
    balances: false,
    surplus: resultC > 0 ? false : null,
    couple: input.isCoupleActive ? input.coupleOpenItems === 0 : null,
    backup: input.driveConnected
      ? input.lastBackupDay !== null && input.lastBackupDay >= input.closeDate
      : null,
  };

  const steps = (Object.keys(auto) as MonthCloseStepId[]).map((id): MonthCloseStep => {
    const state = auto[id];
    if (state === null) return { id, status: 'not_applicable' };
    if (state || done.has(id)) return { id, status: 'done' };
    if (skipped.has(id)) return { id, status: 'skipped' };
    return { id, status: 'pending' };
  });

  return { summary, steps, allResolved: steps.every((s) => s.status !== 'pending') };
}

const STEP_IDS: MonthCloseStepId[] = ['fixed_expenses', 'invoices', 'balances', 'surplus', 'couple', 'backup'];

/** Chave do checklist salvo em app_settings (um por mês). */
export const monthCloseChecklistKey = (monthKey: string) => `month_close_${monthKey}`;

/** Lê o checklist salvo, ignorando o que não for um passo conhecido. */
export function parseMonthCloseChecklist(raw: string | null): MonthCloseChecklist {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const ids = (value: unknown) =>
      Array.isArray(value) ? value.filter((x): x is MonthCloseStepId => STEP_IDS.includes(x as MonthCloseStepId)) : [];
    return { done: ids(parsed?.done), skipped: ids(parsed?.skipped) };
  } catch {
    return {};
  }
}

/** Marca um passo à mão ('done'/'skipped') ou volta para pendente (null). */
export function applyChecklistMark(
  checklist: MonthCloseChecklist,
  id: MonthCloseStepId,
  status: 'done' | 'skipped' | null
): MonthCloseChecklist {
  const done = (checklist.done ?? []).filter((x) => x !== id);
  const skipped = (checklist.skipped ?? []).filter((x) => x !== id);
  if (status === 'done') done.push(id);
  if (status === 'skipped') skipped.push(id);
  return { done, skipped };
}
