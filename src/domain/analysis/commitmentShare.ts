import { FixedExpense } from '../../types';
import { toCents } from '../../utils/currencyMath';
import { getIntervalMonths } from '../../utils/recurrence';

export interface CommitmentItem {
  id: string;
  title: string;
  color: string;
  yearlyCents: number;
}

export interface CommitmentShare {
  items: CommitmentItem[];
  yearlyCents: number;
  monthlyCents: number;
  /** Fatia da renda média; null sem renda conhecida */
  incomePct: number | null;
}

/** Quantas vezes a fixa é cobrada em um ano. */
function chargesPerYear(fe: FixedExpense): number {
  const months = getIntervalMonths(fe);
  if (months !== null) return 12 / months;
  return fe.recurrence === 'semanal' ? 52 : 24;
}

/** Custo anual das fixas ativas e quanto da renda do mês já nasce comprometido. */
export function getCommitmentShare(fixedExpenses: FixedExpense[], monthlyIncomeCents: number): CommitmentShare {
  const items = fixedExpenses
    .filter((fe) => fe.active)
    .map((fe) => ({
      id: fe.id,
      title: fe.title,
      color: fe.categoryColor,
      yearlyCents: Math.round(toCents(fe.amount) * chargesPerYear(fe)),
    }))
    .sort((a, b) => b.yearlyCents - a.yearlyCents);
  const yearlyCents = items.reduce((sum, i) => sum + i.yearlyCents, 0);
  const monthlyCents = Math.round(yearlyCents / 12);
  return {
    items,
    yearlyCents,
    monthlyCents,
    incomePct: monthlyIncomeCents > 0 ? (monthlyCents / monthlyIncomeCents) * 100 : null,
  };
}
