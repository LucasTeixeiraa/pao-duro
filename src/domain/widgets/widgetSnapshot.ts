/**
 * O que os widgets da tela inicial mostram. O Android os desenha com o app fechado, sem JS:
 * por isso vai pronto, já formatado, um retrato para cada um dos próximos dias. Puro.
 */
import { colors } from '../../theme/colors';
import type { Account, SavingsGoal, Transaction } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { daysBetween, dueLabel } from '../../utils/dueLabel';
import { addDaysToDateString, formatCurrency, maskValue } from '../../utils/formatters';
import { computeHouseBudget, HouseBudget, HouseBudgetStatus } from '../household';
import {
  accountsBlock, budgetsBlock, cardsBlock, monthBlock, vaultsBlock, WidgetBudget, WidgetCard, WidgetList, WidgetMonth, WidgetMonthInput,
} from './widgetBlocks';

/** Sem abrir o app por mais que isso, o widget pede para abrir. */
export const WIDGET_DAYS = 14;
const BILLS_AHEAD_DAYS = 30;
/** Um widget de tela cheia mostra umas 12 linhas (em duas colunas, 24); quem corta é a altura dele. */
export const MAX_WIDGET_ROWS = 12;

export interface WidgetBill {
  id: string;
  kind: 'fixed' | 'invoice';
  /** Conta fixa: tocar na linha abre o "Lançar ou ignorar" dela */
  fixedExpenseId?: string;
  title: string;
  amount: number;
  /** 'AAAA-MM-DD' */
  dueDate: string;
}

export interface WidgetInput {
  today: string;
  /** Ocultar valores: o texto já sai mascarado, então nem o aparelho guarda os números */
  privacy: boolean;
  /** Sobra do mês, já descontadas as fixas que faltam */
  remainingBudget: number;
  /** Casal com uma renda só, no celular de quem não a tem */
  withoutIncome: boolean;
  bills: WidgetBill[];
  /** null = sem casal conectado */
  house: { budgets: HouseBudget[]; transactions: Transaction[] } | null;
  accounts: Account[];
  vaults: SavingsGoal[];
  cards: WidgetCard[];
  /** O mês de hoje, não o período escolhido no Início */
  month: WidgetMonthInput & { budgets: WidgetBudget[] };
}

interface WidgetText {
  title: string;
  value: string;
  caption: string;
  color: string;
}

export interface WidgetDay {
  today: WidgetText;
  bills: WidgetList;
  house: WidgetText & { progress: number | null; url: string };
  month: WidgetMonth;
  cards: WidgetList;
  budgets: WidgetList;
}

export interface WidgetSnapshot {
  version: 2;
  /** "Ocultar valores" ligado no app: os textos já vão mascarados */
  privacy: boolean;
  days: Record<string, WidgetDay>;
  /** O que não muda com o dia */
  always: { accounts: WidgetList; vaults: WidgetList };
}

const daysLeftInMonth = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m, 0).getDate() - d + 1;
};

const untilEnd = (days: number): string => (days === 1 ? 'último dia do mês' : `por dia · faltam ${days} dias`);

export function buildWidgetSnapshot(input: WidgetInput): WidgetSnapshot {
  const { today, privacy, bills, house } = input;
  const money = (value: number) => maskValue(formatCurrency(value), privacy);
  const shared = house?.transactions.filter((tx) => tx.isShared) ?? [];

  const todayCard = (day: string, status: HouseBudgetStatus | null): WidgetText => {
    if (input.withoutIncome) {
      const title = 'A casa pode gastar hoje';
      return status?.total && status.perDay !== null
        ? {
            title,
            value: money(status.perDay),
            caption: status.total.remaining > 0 ? untilEnd(daysLeftInMonth(day)) : 'o orçamento da casa acabou',
            color: status.total.remaining > 0 ? colors.income : colors.expense,
          }
        : { title, value: '—', caption: 'Combinem um orçamento da casa', color: colors.textSecondary };
    }
    const title = 'Para gastar hoje';
    if (day.slice(0, 7) !== today.slice(0, 7)) {
      return { title, value: '—', caption: 'Mês novo: abra o app', color: colors.textSecondary };
    }
    const left = daysLeftInMonth(day);
    const cents = Math.max(0, toCents(input.remainingBudget));
    return {
      title,
      value: money(fromCents(Math.floor(cents / left))),
      caption: cents > 0 ? untilEnd(left) : 'sem folga neste mês',
      color: cents > 0 ? colors.income : colors.expense,
    };
  };

  const billsCard = (day: string): WidgetDay['bills'] => {
    const monthStart = `${day.slice(0, 7)}-01`;
    const items = bills
      .map((bill) => ({ bill, days: daysBetween(day, bill.dueDate) }))
      .filter(({ bill, days }) => days <= BILLS_AHEAD_DAYS && (bill.kind === 'invoice' || bill.dueDate >= monthStart))
      .sort((a, b) => a.days - b.days)
      .slice(0, MAX_WIDGET_ROWS)
      .map(({ bill, days }) => {
        const due = dueLabel(days, bill.dueDate);
        return {
          id: bill.id,
          title: bill.title,
          value: money(bill.amount),
          caption: due.text,
          captionColor: due.color,
          url: bill.fixedExpenseId
            ? `dashboard?fixed=${encodeURIComponent(bill.fixedExpenseId)}&due=${bill.dueDate}`
            : 'cards',
        };
      });
    return { items, empty: items.length === 0 ? `Nada a pagar nos próximos ${BILLS_AHEAD_DAYS} dias` : null };
  };

  const houseCard = (day: string, status: HouseBudgetStatus | null): WidgetDay['house'] => {
    const title = 'Orçamento da casa';
    const url = `goals?tab=couple&view=summary&at=${day}`;
    if (!status?.total) {
      return {
        title,
        value: 'Sem orçamento',
        caption: status ? 'Toque para combinar um valor' : 'Conecte o celular de vocês',
        color: colors.textSecondary,
        progress: null,
        url: status ? url : 'settings?open=house',
      };
    }
    const { remaining, usedPct, amount } = status.total;
    return {
      title,
      value: `${remaining < 0 ? 'Passou' : 'Restam'} ${money(Math.abs(remaining))}`,
      caption: `${money(status.spent)} de ${money(amount)}`,
      color: usedPct >= 100 ? colors.expense : usedPct >= 80 ? colors.warning : colors.primary,
      progress: privacy ? null : Math.min(100, usedPct),
      url,
    };
  };

  const days: Record<string, WidgetDay> = {};
  for (let i = 0; i < WIDGET_DAYS; i++) {
    const day = addDaysToDateString(today, i);
    const status = house
      ? computeHouseBudget({ budgets: house.budgets, transactions: shared, monthKey: day.slice(0, 7), today: day })
      : null;
    days[day] = {
      today: todayCard(day, status),
      bills: billsCard(day),
      house: houseCard(day, status),
      month: monthBlock(input.month, day, money, privacy),
      cards: cardsBlock(input.cards, day, money, privacy),
      budgets: budgetsBlock(input.month, day, money, privacy),
    };
  }
  return {
    version: 2,
    privacy,
    days,
    always: { accounts: accountsBlock(input.accounts, money), vaults: vaultsBlock(input.vaults, money, privacy) },
  };
}
