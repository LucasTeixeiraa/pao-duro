import { fromCents, toCents } from '../../utils/currencyMath';
import { Closure, ClosureScope, NetReceiver, SettlementPreview, SharedItem } from './types';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_WEIGHT = 50;

/** 'YYYY-MM-DDTHH:mm' → 'YYYY-MM-DD' */
export const dayOf = (date: string): string => date.slice(0, 10);
export const monthOf = (date: string): string => date.slice(0, 7);

const isValidDay = (value: string): boolean => {
  if (!DAY_RE.test(value)) return false;
  const d = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};

const isOpen = (item: SharedItem) => item.isShared && !item.settlementId;

/** Despesas divididas ainda fora de qualquer acerto, dentro do escopo, em ordem de data. */
export function selectOpenItems(items: SharedItem[], scope: ClosureScope): SharedItem[] {
  return items
    .filter((item) => {
      if (!isOpen(item)) return false;
      const day = dayOf(item.date);
      return scope.mode === 'open_until'
        ? day <= scope.until
        : day >= scope.start && day <= scope.end;
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * Cálculo do acerto de um lote: cada despesa usa o percentual próprio ou o peso
 * do mês dela. Tudo em centavos; a parte da outra pessoa é o resto (sem perda).
 */
export function computeSettlementPreview(
  items: SharedItem[],
  weightsByMonth: Record<string, number>
): SettlementPreview {
  let totalC = 0;
  let myPaidC = 0;
  let myFairC = 0;
  const weights: Record<string, number> = {};
  const days: string[] = [];

  for (const item of items) {
    const amountC = toCents(item.amount);
    const month = monthOf(item.date);
    const monthWeight = weightsByMonth[month] ?? DEFAULT_WEIGHT;
    weights[month] = monthWeight;
    const weight =
      item.customMyWeightPct !== undefined && item.customMyWeightPct !== null
        ? item.customMyWeightPct
        : monthWeight;
    totalC += amountC;
    if (item.paidBy !== 'partner') myPaidC += amountC;
    myFairC += Math.round(amountC * (Math.max(0, Math.min(100, weight)) / 100));
    days.push(dayOf(item.date));
  }

  days.sort();
  const netC = myPaidC - myFairC;
  const netReceiver: NetReceiver = netC > 0 ? 'me' : netC < 0 ? 'partner' : 'none';

  return {
    itemIds: items.map((i) => i.id),
    itemCount: items.length,
    periodStart: days[0] ?? null,
    periodEnd: days[days.length - 1] ?? null,
    months: Object.keys(weights).sort(),
    totalShared: fromCents(totalC),
    myPaid: fromCents(myPaidC),
    partnerPaid: fromCents(totalC - myPaidC),
    myFairShare: fromCents(myFairC),
    partnerFairShare: fromCents(totalC - myFairC),
    netReceiver,
    netAmount: fromCents(Math.abs(netC)),
    weightsByMonth: weights,
  };
}

export type SettlementBlock = 'no_items' | 'invalid_period' | 'overlap';
export type SettlementWarning = 'insufficient_balance' | 'backdated_items';

export interface SettlementValidation {
  blocking: SettlementBlock[];
  warnings: SettlementWarning[];
  /** Precisa de "estou ciente" antes de confirmar */
  requiresAck: boolean;
  canConfirm: boolean;
}

const confirmedOfKind = (closures: Closure[], kind: Closure['kind']) =>
  closures.filter((c) => c.kind === kind && c.status === 'confirmed');

/**
 * Bloqueios duros: lote vazio, período inválido e sobreposição com lote existente.
 * Saldo insuficiente só avisa, mas exige ciência explícita.
 */
export function validateSettlement(input: {
  scope: ClosureScope;
  preview: SettlementPreview;
  closures: Closure[];
  /** 'YYYY-MM-DD' */
  today: string;
  /** Saldo da conta escolhida para pagar/receber; null = desconhecido */
  accountBalance?: number | null;
  acknowledged?: boolean;
}): SettlementValidation {
  const { scope, preview, closures, today, accountBalance, acknowledged } = input;
  const blocking: SettlementBlock[] = [];
  const warnings: SettlementWarning[] = [];
  const confirmed = confirmedOfKind(closures, 'couple_settlement');

  const start = scope.mode === 'custom_range' ? scope.start : null;
  const end = scope.mode === 'custom_range' ? scope.end : scope.until;
  const periodOk =
    isValidDay(end) && end <= today && (start === null || (isValidDay(start) && start <= end));

  if (preview.itemCount === 0) blocking.push('no_items');
  if (!periodOk) blocking.push('invalid_period');
  if (
    periodOk &&
    start !== null &&
    confirmed.some((c) => c.periodStart <= end && c.periodEnd >= start)
  ) {
    blocking.push('overlap');
  }

  if (scope.mode === 'open_until' && preview.periodStart && confirmed.length > 0) {
    const lastEnd = confirmed.reduce((max, c) => (c.periodEnd > max ? c.periodEnd : max), '');
    if (preview.periodStart <= lastEnd) warnings.push('backdated_items');
  }

  if (
    preview.netReceiver === 'partner' &&
    accountBalance !== undefined &&
    accountBalance !== null &&
    toCents(accountBalance) < toCents(preview.netAmount)
  ) {
    warnings.push('insufficient_balance');
  }

  const requiresAck = warnings.includes('insufficient_balance');
  return {
    blocking,
    warnings,
    requiresAck,
    canConfirm: blocking.length === 0 && (!requiresAck || acknowledged === true),
  };
}

export type RevertBlock = 'not_confirmed' | 'not_latest' | 'partner_origin';

const confirmedTime = (c: Closure) => c.confirmedAt ?? c.createdAt;

/**
 * Só o lote confirmado mais recente de cada tipo pode ser desfeito (tipos independentes).
 * Conta só os lotes deste aparelho: um espelho mais novo da outra pessoa não trava o meu.
 */
export function canRevertClosure(
  closure: Closure,
  closures: Closure[]
): { allowed: true } | { allowed: false; reason: RevertBlock } {
  if (closure.status !== 'confirmed') return { allowed: false, reason: 'not_confirmed' };
  if (closure.snapshot?.origin === 'partner') return { allowed: false, reason: 'partner_origin' };
  const newer = confirmedOfKind(closures, closure.kind).some(
    (c) =>
      c.id !== closure.id &&
      (c.snapshot?.origin ?? 'me') === 'me' &&
      (confirmedTime(c) > confirmedTime(closure) ||
        (confirmedTime(c) === confirmedTime(closure) && c.periodEnd > closure.periodEnd))
  );
  return newer ? { allowed: false, reason: 'not_latest' } : { allowed: true };
}
