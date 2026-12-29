/**
 * Alerta de teto do orçamento, em função pura: avisa quando o gasto do mês numa
 * categoria chega a 80% e a 100% do teto, no máximo uma vez por mês e por nível.
 * O disparo fica em `useReminderSync`; o registro do que já foi enviado, em
 * `app_settings` (só no aparelho).
 */
import { Category, Transaction } from '../../types';
import { isExpenseClassification } from '../../utils/classification';
import { toCents } from '../../utils/currencyMath';
import { getLocalDateISO } from '../../utils/formatters';
import { isPaidWithReceivedMoney } from '../household/funding';

export const BUDGET_ALERT_LEVELS = [80, 100] as const;
export type BudgetAlertLevel = (typeof BUDGET_ALERT_LEVELS)[number];

export interface BudgetAlert {
  categoryId: string;
  categoryName: string;
  level: BudgetAlertLevel;
  monthKey: string; // 'YYYY-MM'
}

interface PlanInput {
  categories: Category[];
  transactions: Transaction[];
  now: Date;
  /** Chaves `categoria:nível` já avisadas neste mês. */
  sent: ReadonlySet<string>;
}

const alertKey = (categoryId: string, level: BudgetAlertLevel) => `${categoryId}:${level}`;

export const currentMonthKey = (now: Date): string => getLocalDateISO(now).slice(0, 7);

/** Despesas do mês ("AAAA-MM") por categoria, em centavos. */
export function spentCentsByCategory(transactions: Transaction[], monthKey: string): Map<string, number> {
  const spent = new Map<string, number>();
  for (const tx of transactions) {
    if (!tx.date.startsWith(monthKey) || !isExpenseClassification(tx.classification) || isPaidWithReceivedMoney(tx)) continue;
    spent.set(tx.categoryId, (spent.get(tx.categoryId) ?? 0) + toCents(tx.amount));
  }
  return spent;
}

export function planBudgetAlerts({ categories, transactions, now, sent }: PlanInput): BudgetAlert[] {
  const monthKey = currentMonthKey(now);
  const spentCents = spentCentsByCategory(transactions, monthKey);

  const alerts: BudgetAlert[] = [];
  for (const cat of categories) {
    const limitCents = cat.budgetLimit ? toCents(cat.budgetLimit) : 0;
    if (limitCents <= 0) continue;
    const spent = spentCents.get(cat.id) ?? 0;
    // Do nível mais alto para o mais baixo: quem passou direto dos 100% recebe um aviso só
    const level = [...BUDGET_ALERT_LEVELS].reverse().find((l) => spent * 100 >= limitCents * l);
    if (!level || sent.has(alertKey(cat.id, level))) continue;
    alerts.push({ categoryId: cat.id, categoryName: cat.name, level, monthKey });
  }
  return alerts;
}

/** Lê o registro do mês; de outro mês, ausente ou corrompido, recomeça vazio. */
export function parseSentBudgetAlerts(raw: string | null, monthKey: string): Set<string> {
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw) as { month?: unknown; keys?: unknown };
    if (parsed.month !== monthKey || !Array.isArray(parsed.keys)) return new Set();
    return new Set(parsed.keys.filter((k): k is string => typeof k === 'string'));
  } catch {
    return new Set();
  }
}

/** Registro atualizado: o nível 100 marca também o 80, que não deve chegar depois. */
export function serializeSentBudgetAlerts(
  monthKey: string,
  sent: ReadonlySet<string>,
  fired: BudgetAlert[]
): string {
  const keys = new Set(sent);
  for (const a of fired) {
    for (const level of BUDGET_ALERT_LEVELS) {
      if (level <= a.level) keys.add(alertKey(a.categoryId, level));
    }
  }
  return JSON.stringify({ month: monthKey, keys: [...keys] });
}

/** Texto do aviso: só categoria e nível, nunca valores (a tela de bloqueio ignora o Modo Privacidade). */
export function budgetAlertText(alert: BudgetAlert): { title: string; body: string } {
  return alert.level >= 100
    ? { title: `${alert.categoryName} chegou ao teto do mês`, body: 'Toque para ver o orçamento no Planejar.' }
    : { title: `${alert.categoryName} chegou a 80% do teto`, body: 'Ainda dá para ajustar até o fim do mês.' };
}
