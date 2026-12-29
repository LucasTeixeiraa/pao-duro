/**
 * Blocos dos widgets de contas, mês, faturas, caixinhas e tetos: textos prontos, sem React.
 * `money` já vem mascarado quando os valores estão ocultos; nesse caso (`privacy`) porcentagens
 * e barras também ficam de fora, porque contam quase o mesmo.
 */
import { colors } from '../../theme/colors';
import type { Account, Category, CreditCard, InvoicePayment, SavingsGoal, Transaction } from '../../types';
import { getCardInvoiceState } from '../../utils/billing';
import { fromCents, toCents } from '../../utils/currencyMath';
import { daysBetween, dueLabel } from '../../utils/dueLabel';
import { formatMonthLongBR } from '../../utils/formatters';
import { spentCentsByCategory } from '../reminders/budgetAlerts';

type Money = (value: number) => string;

/** Linha de um widget de lista. Os nomes dos campos são os que `rowOf` lê no Kotlin. */
export interface WidgetItem {
  id: string;
  title: string;
  value: string;
  valueColor?: string;
  caption?: string;
  captionColor?: string;
  /** Bolinha com a cor da conta, do cartão ou da categoria */
  dot?: string;
  /** 0 a 100; null = sem barra */
  progress?: number | null;
  progressColor?: string;
  /** Rota aberta ao tocar na linha; sem ela, vale a do widget */
  url?: string;
}

export interface WidgetList {
  /** Total, no topo */
  headline?: string;
  items: WidgetItem[];
  empty: string | null;
}

const sum = (values: number[]): number => fromCents(values.reduce((total, v) => total + toCents(v), 0));
const isInvestment = (account: Account): boolean => account.type === 'investment';
/** Verde até 80% do limite, amarelo até 100%, vermelho depois */
const usageColor = (pct: number, danger = 100): string =>
  pct >= danger ? colors.expense : pct >= 80 ? colors.warning : colors.primary;

/** Saldo das contas ativas. O total é o do Início, sem investimentos: por isso eles vêm no fim e apagados. */
export function accountsBlock(accounts: Account[], money: Money): WidgetList {
  const active = accounts
    .filter((a) => a.isActive)
    .sort(
      (a, b) =>
        Number(isInvestment(a)) - Number(isInvestment(b)) || Number(b.isFavorite) - Number(a.isFavorite) || a.order - b.order
    );
  return {
    headline: money(sum(active.filter((a) => !isInvestment(a)).map((a) => a.balance))),
    items: active.map((a) => ({
      id: a.id,
      title: a.name,
      value: money(a.balance),
      valueColor: a.balance < 0 ? colors.expense : isInvestment(a) ? colors.textSecondary : undefined,
      dot: a.color,
    })),
    empty: active.length === 0 ? 'Crie uma conta na Carteira' : null,
  };
}

export interface WidgetMonthInput {
  monthKey: string;
  income: number;
  expense: number;
}

export interface WidgetMonth {
  title: string;
  income: string | null;
  expense: string | null;
  balance: string | null;
  balanceColor: string;
  /** Quanto da renda do mês já foi gasto */
  progress: number | null;
  empty: string | null;
}

/** Quanto ganhou, quanto gastou e o que sobrou no mês. */
export function monthBlock(month: WidgetMonthInput, day: string, money: Money, privacy: boolean): WidgetMonth {
  const title = formatMonthLongBR(day.slice(0, 7)).toLowerCase();
  if (day.slice(0, 7) !== month.monthKey) {
    return {
      title, income: null, expense: null, balance: null, balanceColor: colors.textSecondary, progress: null,
      empty: 'Mês novo: abra o app',
    };
  }
  const income = toCents(month.income);
  const expense = toCents(month.expense);
  const balance = income - expense;
  return {
    title,
    income: money(month.income),
    expense: money(month.expense),
    balance: money(fromCents(balance)),
    balanceColor: balance < 0 ? colors.expense : colors.income,
    progress: privacy || income <= 0 ? null : Math.min(100, Math.round((expense / income) * 100)),
    empty: null,
  };
}

export interface WidgetCard {
  id: string;
  name: string;
  color: string;
  usedPct: number;
  /** A que vence primeiro (fechada, se houver); null = nada a pagar */
  invoice: { amount: number; dueDate: string; closed: boolean } | null;
}

/** Situação de cada cartão ativo. Compras no crédito sem cartão contam só no primeiro, como na Carteira. */
export function widgetCards(cards: CreditCard[], transactions: Transaction[], payments: InvoicePayment[]): WidgetCard[] {
  return cards
    .filter((card) => card.isActive)
    .map((card, index) => {
      const { closed, open, usedPct } = getCardInvoiceState(card, transactions, payments, index === 0);
      const next = closed ?? (open.remaining > 0 ? open : null);
      return {
        id: card.id,
        name: card.name,
        color: card.color,
        usedPct,
        invoice: next ? { amount: next.remaining, dueDate: next.cycle.dueDate, closed: next === closed } : null,
      };
    });
}

/** Faturas dos cartões, da que vence antes para a que vence depois. */
export function cardsBlock(cards: WidgetCard[], day: string, money: Money, privacy: boolean): WidgetList {
  const far = '9999';
  const sorted = [...cards].sort((a, b) => (a.invoice?.dueDate ?? far).localeCompare(b.invoice?.dueDate ?? far));
  return {
    headline: money(sum(cards.map((c) => c.invoice?.amount ?? 0))),
    items: sorted.map(({ id, name, color, usedPct, invoice }) => {
      const pct = Math.round(usedPct);
      const due = invoice ? dueLabel(daysBetween(day, invoice.dueDate), invoice.dueDate) : null;
      const status = !invoice || !due
        ? 'Nada a pagar'
        : invoice.closed
          ? due.text
          : `Aberta · dia ${invoice.dueDate.slice(8)}/${invoice.dueDate.slice(5, 7)}`;
      return {
        id,
        title: name,
        value: money(invoice?.amount ?? 0),
        caption: privacy || !invoice ? status : `${status} · ${pct}% do limite`,
        captionColor: invoice?.closed ? due?.color : undefined,
        dot: color,
        progress: privacy ? null : pct,
        progressColor: usageColor(pct, 90),
      };
    }),
    empty: cards.length === 0 ? 'Cadastre um cartão na Carteira' : null,
  };
}

/** Caixinhas em andamento, com quanto falta para a meta. O total conta todas, como no Início. */
export function vaultsBlock(goals: SavingsGoal[], money: Money, privacy: boolean): WidgetList {
  const open = goals.filter((g) => !g.isCompleted);
  return {
    headline: money(sum(goals.map((g) => g.currentAmount))),
    items: open.map((g) => {
      const target = toCents(g.targetAmount);
      const pct = target > 0 ? Math.min(100, Math.floor((toCents(g.currentAmount) / target) * 100)) : null;
      return {
        id: g.id,
        title: g.name,
        value: money(g.currentAmount),
        caption: privacy ? undefined : pct === null ? 'Sem meta' : `${pct}% de ${money(g.targetAmount)}`,
        dot: g.color,
        progress: privacy ? null : pct,
        progressColor: g.color,
      };
    }),
    empty: open.length === 0 ? 'Crie uma caixinha na Carteira' : null,
  };
}

export interface WidgetBudget {
  id: string;
  name: string;
  color: string;
  spent: number;
  limit: number;
}

/** Gasto do mês em cada categoria com teto (o Início pode estar olhando outro período). */
export function spentByBudget(categories: Category[], transactions: Transaction[], monthKey: string): WidgetBudget[] {
  const spent = spentCentsByCategory(transactions, monthKey);
  return categories
    .filter((c) => (c.budgetLimit ?? 0) > 0)
    .map((c) => ({ id: c.id, name: c.name, color: c.color, spent: fromCents(spent.get(c.id) ?? 0), limit: c.budgetLimit ?? 0 }));
}

/** Tetos do mês, do mais apertado para o mais folgado. No mês novo todos recomeçam. */
export function budgetsBlock(
  month: { monthKey: string; budgets: WidgetBudget[] },
  day: string,
  money: Money,
  privacy: boolean
): WidgetList {
  const sameMonth = day.slice(0, 7) === month.monthKey;
  const items = month.budgets
    .map((b) => {
      const spent = sameMonth ? toCents(b.spent) : 0;
      const limit = toCents(b.limit);
      return { ...b, left: limit - spent, pct: Math.round((spent / limit) * 100) };
    })
    .sort((a, b) => b.pct - a.pct)
    .map(({ id, name, color, left, pct }) => ({
      id,
      title: name,
      value: privacy ? '••' : `${pct}%`,
      caption: privacy ? undefined : `${left < 0 ? 'Passou' : 'Restam'} ${money(fromCents(Math.abs(left)))}`,
      captionColor: left < 0 ? colors.expense : undefined,
      dot: color,
      progress: privacy ? null : Math.min(100, pct),
      progressColor: usageColor(pct),
    }));
  return { items, empty: items.length === 0 ? 'Defina um teto no Planejar' : null };
}
