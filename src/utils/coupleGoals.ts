import { CoupleGoal } from '../types';
import { calculateProportionalWeights, fromCents, toCents } from './currencyMath';

export interface PersonShare {
  /** Percentual da meta que cabe à pessoa */
  pct: number;
  /** Parte da pessoa no valor alvo */
  share: number;
  contributed: number;
  /** Quanto ainda falta a pessoa aportar (0 se já cumpriu a parte) */
  remaining: number;
  /** Quanto por mês até o prazo (undefined sem prazo) */
  perMonth?: number;
}

export interface CoupleGoalPlan {
  saved: number;
  progressPct: number;
  done: boolean;
  monthsLeft?: number;
  me: PersonShare;
  partner: PersonShare;
}

/** Meses inteiros de hoje até o prazo (mínimo 1; o mês do prazo conta). */
export function monthsUntil(targetDate: string, today: Date = new Date()): number {
  const [y, m] = targetDate.split('-').map(Number);
  const months = (y - today.getFullYear()) * 12 + (m - 1 - today.getMonth()) + 1;
  return Math.max(1, months);
}

/**
 * Divide a meta pela proporção das rendas do mês (renda maior, parte maior).
 * O rateio manual das despesas ("meio a meio", "tudo meu") não vale para metas.
 * Centavos: a parte do outro é o alvo menos a minha (regra do resto).
 */
export function planCoupleGoal(
  goal: CoupleGoal,
  myIncome: number,
  partnerIncome: number,
  today: Date = new Date()
): CoupleGoalPlan {
  const { myWeightPct, partnerWeightPct } = calculateProportionalWeights(myIncome, partnerIncome);
  const targetC = toCents(goal.targetAmount);
  const myShareC = Math.round((targetC * myWeightPct) / 100);
  const partnerShareC = targetC - myShareC;
  const myC = toCents(goal.myContributed);
  const partnerC = toCents(goal.partnerContributed);
  const savedC = myC + partnerC;
  const monthsLeft = goal.targetDate ? monthsUntil(goal.targetDate, today) : undefined;

  const person = (pct: number, shareC: number, contributedC: number): PersonShare => {
    const remainingC = Math.max(0, shareC - contributedC);
    return {
      pct,
      share: fromCents(shareC),
      contributed: fromCents(contributedC),
      remaining: fromCents(remainingC),
      perMonth: monthsLeft ? fromCents(Math.ceil(remainingC / monthsLeft)) : undefined,
    };
  };

  return {
    saved: fromCents(savedC),
    progressPct: targetC > 0 ? Math.min(100, (savedC / targetC) * 100) : 0,
    done: savedC >= targetC,
    monthsLeft,
    me: person(myWeightPct, myShareC, myC),
    partner: person(partnerWeightPct, partnerShareC, partnerC),
  };
}
