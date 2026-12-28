/** Simulador de compra parcelada: quanto custa parcelar e se a parcela cabe no mês. Puro. */
import { shiftMonth } from '../analysis/months';

export interface InstallmentCost {
  totalCents: number;
  /** Quanto se paga a mais do que à vista */
  extraCents: number;
  /** Juros embutidos, ao mês (%) */
  monthlyRatePct: number;
}

/** Valor presente de `n` parcelas a partir do mês que vem. */
const presentValue = (installment: number, n: number, rate: number) =>
  rate === 0 ? installment * n : (installment * (1 - (1 + rate) ** -n)) / rate;

export function getInstallmentCost(input: {
  cashCents: number;
  installmentCents: number;
  installments: number;
}): InstallmentCost {
  const { cashCents, installmentCents, installments } = input;
  const totalCents = installmentCents * installments;
  // Até 1 centavo por parcela é arredondamento
  if (cashCents <= 0 || totalCents <= cashCents + installments) {
    return { totalCents, extraCents: 0, monthlyRatePct: 0 };
  }
  let low = 0;
  let high = 1;
  while (presentValue(installmentCents, installments, high) > cashCents) high *= 2;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (presentValue(installmentCents, installments, mid) > cashCents) low = mid;
    else high = mid;
  }
  return { totalCents, extraCents: totalCents - cashCents, monthlyRatePct: high * 100 };
}

export type PurchaseVerdict = 'fits' | 'tight' | 'no';

export interface PurchaseProjection {
  months: { month: string; beforeCents: number; purchaseCents: number }[];
  lastMonth: string;
  /** Maior fatia da renda já comprometida (fixas, parcelas e a compra) */
  peakPct: number | null;
  /** O que sobra num mês comum depois da parcela */
  leftoverCents: number | null;
  verdict: PurchaseVerdict | null;
}

const MIN_MONTHS = 6;
const MAX_MONTHS = 12;
/** Folga mínima da renda para dizer que cabe */
const SLACK = 0.1;

export function projectPurchase(input: {
  /** Mês da compra; a primeira parcela cai no seguinte */
  startMonth: string;
  installmentCents: number;
  installments: number;
  /** Médias mensais dos últimos meses completos */
  incomeCents: number;
  expenseCents: number;
  /** Fixas por mês */
  fixedCents: number;
  openInstallments: { month: string; cents: number }[];
}): PurchaseProjection {
  const { startMonth, installmentCents, installments, incomeCents, expenseCents, fixedCents } = input;
  const open = new Map(input.openInstallments.map((m) => [m.month, m.cents]));
  const count = Math.min(MAX_MONTHS, Math.max(MIN_MONTHS, installments));
  const months = Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(startMonth, i + 1);
    return {
      month,
      beforeCents: fixedCents + (open.get(month) ?? 0),
      purchaseCents: i < installments ? installmentCents : 0,
    };
  });
  const known = incomeCents > 0;
  const leftoverCents = known ? incomeCents - expenseCents - installmentCents : null;
  return {
    months,
    lastMonth: shiftMonth(startMonth, installments),
    peakPct: known ? (Math.max(...months.map((m) => m.beforeCents + m.purchaseCents)) / incomeCents) * 100 : null,
    leftoverCents,
    verdict:
      leftoverCents === null ? null : leftoverCents < 0 ? 'no' : leftoverCents < incomeCents * SLACK ? 'tight' : 'fits',
  };
}
