/** app_settings.month_close_day: dia 1–31 (limitado ao mês) ou último dia útil. */
export type MonthCloseDay = number | 'last_business_day';

export const MONTH_CLOSE_DAY_KEY = 'month_close_day';
export const DEFAULT_MONTH_CLOSE_DAY: MonthCloseDay = 'last_business_day';

/** Dias do mês seguinte em que ainda oferecemos fechar o mês anterior. */
export const PREVIOUS_MONTH_GRACE_DAYS = 7;

const pad = (n: number) => String(n).padStart(2, '0');
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

export function parseMonthCloseDay(raw: string | null | undefined): MonthCloseDay {
  if (!raw || raw === 'last_business_day') return DEFAULT_MONTH_CLOSE_DAY;
  const n = Number(raw);
  if (!Number.isInteger(n)) return DEFAULT_MONTH_CLOSE_DAY;
  return Math.max(1, Math.min(31, n));
}

/** Data de fechamento ('YYYY-MM-DD') de um mês 'YYYY-MM'. Sem feriados: só fim de semana. */
export function resolveCloseDate(setting: MonthCloseDay, monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  const last = daysInMonth(year, month);
  let day: number;
  if (setting === 'last_business_day') {
    day = last;
    // 0 = domingo, 6 = sábado
    while ([0, 6].includes(new Date(Date.UTC(year, month - 1, day)).getUTCDay())) day--;
  } else {
    day = Math.max(1, Math.min(last, Math.trunc(setting)));
  }
  return `${year}-${pad(month)}-${pad(day)}`;
}

const previousMonth = (monthKey: string): string => {
  const [year, month] = monthKey.split('-').map(Number);
  return month === 1 ? `${year - 1}-12` : `${year}-${pad(month - 1)}`;
};

/**
 * Mês que o card "Fechar <mês>" deve oferecer hoje, ou null. O mês anterior ainda
 * aberto vem primeiro, nos primeiros dias do mês; depois, o mês atual a partir da
 * data de fechamento. O acesso manual continua valendo em qualquer data.
 */
export function resolveMonthToOffer(input: {
  setting: MonthCloseDay;
  /** 'YYYY-MM-DD' */
  today: string;
  closedMonths: string[];
}): string | null {
  const { setting, today, closedMonths } = input;
  const closed = new Set(closedMonths);
  const current = today.slice(0, 7);
  const prev = previousMonth(current);
  if (Number(today.slice(8, 10)) <= PREVIOUS_MONTH_GRACE_DAYS && !closed.has(prev)) return prev;
  if (today >= resolveCloseDate(setting, current) && !closed.has(current)) return current;
  return null;
}
