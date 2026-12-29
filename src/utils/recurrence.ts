import { FixedExpense, RecurrenceType, Transaction } from '../types';
import { fromCents, toCents } from './currencyMath';

/**
 * Datas de vencimento das despesas fixas pela frequência real.
 *
 * - Por mês (mensal, anual e "a cada N meses": bimestral, trimestral, semestral…):
 *   cai no `dueDay` (dia 31 vira o último dia em meses curtos), a cada N meses
 *   contados a partir do mês de início (`startDate`).
 * - Por dia (semanal = 7, quinzenal = 15): a primeira cobrança é no `dueDay` do mês
 *   de início e as próximas vêm a cada 7/15 dias.
 * A duração (`meses` ou `data_fim`) limita o último mês com cobrança.
 */

type RecurrenceSource = Pick<
  FixedExpense,
  'recurrence' | 'customIntervalMonths' | 'dueDay' | 'startDate' | 'durationMode' | 'durationMonths' | 'endDate'
>;

export type RecurrenceOptionKey =
  | 'mensal'
  | 'bimestral'
  | 'trimestral'
  | 'semestral'
  | 'anual'
  | 'quinzenal'
  | 'semanal'
  | 'personalizada';

export interface RecurrenceOption {
  key: RecurrenceOptionKey;
  label: string;
  recurrence: RecurrenceType;
  /** Só para recorrência por meses personalizada */
  months?: number;
}

/** Opções mostradas na tela (bimestral/trimestral/semestral são "a cada N meses"). */
export const RECURRENCE_OPTIONS: RecurrenceOption[] = [
  { key: 'mensal', label: 'Mensal', recurrence: 'mensal' },
  { key: 'bimestral', label: 'Bimestral', recurrence: 'personalizada', months: 2 },
  { key: 'trimestral', label: 'Trimestral', recurrence: 'personalizada', months: 3 },
  { key: 'semestral', label: 'Semestral', recurrence: 'personalizada', months: 6 },
  { key: 'anual', label: 'Anual', recurrence: 'anual' },
  { key: 'quinzenal', label: 'Quinzenal', recurrence: 'quinzenal' },
  { key: 'semanal', label: 'Semanal', recurrence: 'semanal' },
  { key: 'personalizada', label: 'Outra', recurrence: 'personalizada' },
];

const PRESET_MONTHS: Record<number, RecurrenceOptionKey> = {
  1: 'mensal',
  2: 'bimestral',
  3: 'trimestral',
  6: 'semestral',
  12: 'anual',
};

/** Qual opção da tela corresponde à recorrência gravada. */
export function getRecurrenceOptionKey(
  recurrence: RecurrenceType,
  customIntervalMonths?: number
): RecurrenceOptionKey {
  if (recurrence !== 'personalizada') return recurrence;
  return PRESET_MONTHS[customIntervalMonths ?? 1] ?? 'personalizada';
}

/** Intervalo em meses (recorrências por mês) ou null (semanal/quinzenal). */
export function getIntervalMonths(fe: Pick<FixedExpense, 'recurrence' | 'customIntervalMonths'>): number | null {
  switch (fe.recurrence) {
    case 'mensal':
      return 1;
    case 'anual':
      return 12;
    case 'personalizada':
      return Math.max(1, Math.round(fe.customIntervalMonths ?? 1));
    default:
      return null;
  }
}

const intervalDays = (recurrence: RecurrenceType): number => (recurrence === 'semanal' ? 7 : 15);

/** "Mensal", "A cada 4 meses", "Quinzenal"… */
export function getRecurrenceLabel(fe: Pick<FixedExpense, 'recurrence' | 'customIntervalMonths'>): string {
  const key = getRecurrenceOptionKey(fe.recurrence, fe.customIntervalMonths);
  if (key === 'personalizada') return `A cada ${getIntervalMonths(fe)} meses`;
  return RECURRENCE_OPTIONS.find((o) => o.key === key)?.label ?? 'Mensal';
}

/** "Todo dia 10", "Dia 10, a cada 3 meses", "Toda semana desde 05/11"… */
export function getDueLabel(fe: RecurrenceSource): string {
  const months = getIntervalMonths(fe);
  if (months === 1) return `Todo dia ${fe.dueDay}`;
  if (months !== null) return `Dia ${fe.dueDay}`;
  const anchor = anchorDate(fe);
  return `Desde ${anchor.slice(8, 10)}/${anchor.slice(5, 7)}`;
}

// ─── Datas ───────────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');

const toMonthIndex = (monthKey: string): number => {
  const [y, m] = monthKey.split('-').map(Number);
  return y * 12 + (m - 1);
};

const fromMonthIndex = (index: number): string => `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;

/** Dia de vencimento no mês, respeitando meses curtos (31 → último dia). */
export const dueDateInMonth = (monthKey: string, dueDay: number): string => {
  const [y, m] = monthKey.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return `${monthKey}-${pad(Math.min(Math.max(1, dueDay), lastDay))}`;
};

const toUtcDays = (date: string): number => {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};

const fromUtcDays = (days: number): string => {
  const dt = new Date(days * 86400000);
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
};

const startMonthOf = (fe: RecurrenceSource): string => (fe.startDate || '1970-01').slice(0, 7);

const anchorDate = (fe: RecurrenceSource): string => dueDateInMonth(startMonthOf(fe), fe.dueDay);

/** Último mês com cobrança ("YYYY-MM") ou null quando é contínua. */
function lastMonthOf(fe: RecurrenceSource): string | null {
  if (fe.durationMode === 'meses' && fe.durationMonths && fe.durationMonths > 0) {
    return fromMonthIndex(toMonthIndex(startMonthOf(fe)) + fe.durationMonths - 1);
  }
  if (fe.durationMode === 'data_fim' && fe.endDate) return fe.endDate.slice(0, 7);
  return fe.endDate ? fe.endDate.slice(0, 7) : null;
}

/** Vencimentos da despesa fixa entre `from` e `to` ("YYYY-MM-DD", inclusive), em ordem. */
export function getFixedExpenseDueDates(fe: RecurrenceSource, from: string, to: string): string[] {
  const fromDay = from.slice(0, 10);
  const toDay = to.slice(0, 10);
  if (fromDay > toDay) return [];
  const lastMonth = lastMonthOf(fe);
  const startMonth = startMonthOf(fe);
  const dates: string[] = [];

  const months = getIntervalMonths(fe);
  if (months !== null) {
    const startIdx = toMonthIndex(startMonth);
    const endIdx = Math.min(
      toMonthIndex(toDay.slice(0, 7)),
      lastMonth ? toMonthIndex(lastMonth) : Number.MAX_SAFE_INTEGER
    );
    let idx = Math.max(startIdx, toMonthIndex(fromDay.slice(0, 7)));
    const offset = (idx - startIdx) % months;
    if (offset !== 0) idx += months - offset;
    for (; idx <= endIdx; idx += months) {
      const date = dueDateInMonth(fromMonthIndex(idx), fe.dueDay);
      if (date >= fromDay && date <= toDay) dates.push(date);
    }
    return dates;
  }

  const step = intervalDays(fe.recurrence);
  const anchor = toUtcDays(anchorDate(fe));
  const fromN = toUtcDays(fromDay);
  const toN = toUtcDays(toDay);
  let n = anchor;
  if (fromN > anchor) n = anchor + Math.ceil((fromN - anchor) / step) * step;
  for (; n <= toN; n += step) {
    const date = fromUtcDays(n);
    if (lastMonth && date.slice(0, 7) > lastMonth) break;
    dates.push(date);
  }
  return dates;
}

/** Datas ("YYYY-MM-DD") dos lançamentos já feitos de cada despesa fixa. */
export function getLaunchedFixedDates(transactions: Transaction[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const tx of transactions) {
    if (!tx.isFixed || !tx.fixedExpenseId) continue;
    const list = map.get(tx.fixedExpenseId) ?? [];
    list.push(tx.date.slice(0, 10));
    map.set(tx.fixedExpenseId, list);
  }
  return map;
}

/**
 * Um vencimento já foi lançado? Nas recorrências por mês vale qualquer lançamento
 * da despesa no mesmo mês; nas semanais/quinzenais, um lançamento a menos de meio
 * intervalo do vencimento.
 */
export function isDueDateLaunched(fe: RecurrenceSource, dueDate: string, launchedDates: string[]): boolean {
  if (getIntervalMonths(fe) !== null) {
    const monthKey = dueDate.slice(0, 7);
    return launchedDates.some((d) => d.startsWith(monthKey));
  }
  const half = intervalDays(fe.recurrence) / 2;
  const due = toUtcDays(dueDate);
  return launchedDates.some((d) => Math.abs(toUtcDays(d) - due) < half);
}

/**
 * Datas gravadas que ignoram este vencimento (para desfazer). Mesmo critério de "lançado":
 * mudar o dia do vencimento não traz de volta a cobrança ignorada.
 */
export function getSkipsOf(fe: FixedExpense, dueDate: string): string[] {
  return (fe.skippedDates ?? []).filter((d) => isDueDateLaunched(fe, dueDate, [d]));
}

export function isDueDateSkipped(fe: FixedExpense, dueDate: string): boolean {
  return getSkipsOf(fe, dueDate).length > 0;
}

/** Lançado ou ignorado: não há mais o que pagar neste vencimento. */
export function isDueDateResolved(fe: FixedExpense, dueDate: string, launchedDates: string[]): boolean {
  return isDueDateLaunched(fe, dueDate, launchedDates) || isDueDateSkipped(fe, dueDate);
}

/** Primeiro e último dia em que um pagamento conta como este vencimento. */
export function getOccurrenceWindow(fe: RecurrenceSource, dueDate: string): { from: string; to: string } {
  if (getIntervalMonths(fe) !== null) {
    const monthKey = dueDate.slice(0, 7);
    return { from: `${monthKey}-01`, to: dueDateInMonth(monthKey, 31) };
  }
  // Antes de meio intervalo, para nunca encostar na cobrança vizinha
  const reach = Math.ceil(intervalDays(fe.recurrence) / 2) - 1;
  const due = toUtcDays(dueDate);
  return { from: fromUtcDays(due - reach), to: fromUtcDays(due + reach) };
}

/** Vencimentos ainda não lançados nem ignorados de uma despesa fixa ativa entre `from` e `to`. */
export function getPendingDueDates(
  fe: FixedExpense,
  from: string,
  to: string,
  launched: Map<string, string[]>
): string[] {
  if (!fe.active) return [];
  const done = launched.get(fe.id) ?? [];
  return getFixedExpenseDueDates(fe, from, to).filter((d) => !isDueDateResolved(fe, d, done));
}

/** O que ignorar ao pular de `dueDate` até `until` (férias). A cobrança escolhida entra sempre. */
export function getSkipDates(
  fe: FixedExpense,
  dueDate: string,
  until: string,
  launched: Map<string, string[]>
): string[] {
  const rest = getPendingDueDates(fe, dueDate, until, launched).filter((d) => d !== dueDate);
  return [dueDate, ...rest];
}

/** Próxima cobrança a pagar: a atrasada do mês de `today`, se houver, ou a seguinte. null = pausada ou encerrada. */
export function getNextPendingDueDate(
  fe: FixedExpense,
  today: string,
  launched: Map<string, string[]>
): string | null {
  const to = fromUtcDays(toUtcDays(today) + 800);
  return getPendingDueDates(fe, `${today.slice(0, 7)}-01`, to, launched)[0] ?? null;
}

/** Soma das cobranças ainda não lançadas no mês ("YYYY-MM") de todas as despesas fixas ativas. */
export function getPendingFixedTotalInMonth(
  fixedExpenses: FixedExpense[],
  monthKey: string,
  transactions: Transaction[]
): number {
  const launched = getLaunchedFixedDates(transactions);
  const from = `${monthKey}-01`;
  const to = dueDateInMonth(monthKey, 31);
  let cents = 0;
  for (const fe of fixedExpenses) {
    cents += getPendingDueDates(fe, from, to, launched).length * toCents(fe.amount);
  }
  return fromCents(cents);
}

/** Próximo vencimento depois de `after` ("YYYY-MM-DD"), olhando até ~2 anos à frente. */
export function getNextDueDate(fe: RecurrenceSource, after: string): string | null {
  const from = fromUtcDays(toUtcDays(after) + 1);
  const to = fromUtcDays(toUtcDays(after) + 800);
  return getFixedExpenseDueDates(fe, from, to)[0] ?? null;
}
