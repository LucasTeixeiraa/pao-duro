/**
 * Helpers para formatação de moeda e datas no padrão brasileiro (pt-BR)
 */

import type { DashboardPeriodFilter, DashboardPeriodPreset } from '../types';

export const formatCurrency = (value: number): string => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
};

export const formatCentsToBRL = (cents: number): string => {
  const value = (cents || 0) / 100;
  const formatted = value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `R$ ${formatted}`;
};

export const maskValue = (formattedValue: string, isPrivacy: boolean): string => {
  if (!isPrivacy) return formattedValue;
  return 'R$ ••••••';
};

/** Texto livre (ex.: notificação do banco) com cada valor em reais mascarado no Modo Privacidade. */
export const maskAmountsInText = (text: string, isPrivacy: boolean): string =>
  isPrivacy ? text.replace(/R\$[\s\u00A0]*-?\d[\d.]*(,\d{1,2})?/g, 'R$ ••••••') : text;

/** Primeira letra maiúscula, para começar frase com um nome que pode ser "seu par". */
export const capitalizeFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export function formatPercentage(value: number, maxDecimals: number = 2): string {
  if (!Number.isFinite(value) || Number.isNaN(value)) return '0%';
  const rounded = Number(Math.round(Number(value + 'e' + maxDecimals)) + 'e-' + maxDecimals);
  return `${rounded.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  })}%`;
}

export const formatDateBR = (dateString: string): string => {
  if (!dateString) return '';
  // Se for YYYY-MM-DDTHH:mm ou YYYY-MM-DD
  const hasTime = dateString.includes('T');
  const [datePart, timePart] = dateString.split('T');
  const parts = datePart.split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    const formattedDate = `${day}/${month}/${year}`;
    if (hasTime && timePart) {
      const [hour, minute] = timePart.split(':');
      return `${formattedDate} às ${hour}:${minute}`;
    }
    return formattedDate;
  }
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return dateString;
  return new Intl.DateTimeFormat('pt-BR').format(date);
};

export const formatDateTimeBR = formatDateBR;

export const formatDateOnlyBR = (dateString: string): string => {
  if (!dateString) return '';
  const datePart = dateString.split('T')[0];
  const parts = datePart.split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  }
  return datePart;
};

export const formatTimeBR = (dateString: string): string => {
  if (!dateString || !dateString.includes('T')) return '';
  const timePart = dateString.split('T')[1];
  if (timePart) {
    const [hour, minute] = timePart.split(':');
    return `${hour}:${minute}`;
  }
  return '';
};

const MONTH_SHORT_BR = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** "2026-11" → "Nov/2026" */
export const formatMonthShortBR = (monthKey: string): string => {
  const month = MONTH_SHORT_BR[Number(monthKey.slice(5, 7)) - 1];
  return month ? `${month}/${monthKey.slice(0, 4)}` : monthKey;
};

const MONTH_LONG_BR = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** "2027-02" → "fevereiro"; com `withYear`, "fevereiro de 2027" */
export const formatMonthLongBR = (monthKey: string, withYear = false): string => {
  const month = MONTH_LONG_BR[Number(monthKey.slice(5, 7)) - 1];
  if (!month) return monthKey;
  return withYear ? `${month} de ${monthKey.slice(0, 4)}` : month;
};

export const formatMonthYearBR = (monthKey: string): string => {
  // monthKey no formato "YYYY-MM"
  const [year, month] = monthKey.split('-');
  const date = new Date(Number(year), Number(month) - 1, 1);
  const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(date);
  return `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} de ${year}`;
};

/**
 * Dias que faltam no mês CONTANDO HOJE (dia 19 de um mês de 30 → 12).
 * Fonte única para "Para gastar hoje" e "Previsão".
 */
export const getDaysLeftInMonth = (today: Date = new Date()): number => {
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  return Math.max(1, daysInMonth - today.getDate() + 1);
};

export const getCurrentMonthKey = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

export const getPreviousMonthKey = (currentMonthKey: string): string => {
  const [yearStr, monthStr] = currentMonthKey.split('-');
  let year = parseInt(yearStr, 10);
  let month = parseInt(monthStr, 10) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
};

export const getTodayDateString = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getTodayDateTimeString = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

/**
 * Data civil local (AAAA-MM-DD) de um Date qualquer. Nunca use toISOString().slice(0, 10)
 * para isso: depois das 21h no Brasil o UTC já está no dia seguinte.
 */
export const getLocalDateISO = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatLocalDate = getLocalDateISO;

/** Mês (AAAA-MM) de uma data AAAA-MM-DD ou AAAA-MM-DDTHH:mm. */
export const monthKeyOfDate = (date: string): string => date.slice(0, 7);

export const addDaysToDateString = (dateStr: string, days: number): string => {
  const clean = dateStr.slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return getTodayDateString();
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatLocalDate(dt);
};

export const addMonthsToDateString = (
  dateStr: string,
  monthsToAdd: number
): string => {
  const clean = dateStr.slice(0, 10);
  const timePart = dateStr.includes('T') ? dateStr.split('T')[1] : undefined;
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return dateStr;

  const targetMonthIndex = m - 1 + monthsToAdd;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const maxDayInMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(d, maxDayInMonth);

  const dateOnly = `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(
    clampedDay
  ).padStart(2, '0')}`;
  return timePart ? `${dateOnly}T${timePart}` : dateOnly;
};

export const getMonthRange = (
  monthKey: string
): { startDate: string; endDate: string } => {
  const [yStr, mStr] = monthKey.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  if (isNaN(year) || isNaN(month)) {
    const fallbackKey = getCurrentMonthKey();
    return getMonthRange(fallbackKey);
  }
  const lastDay = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, '0');
  return {
    startDate: `${year}-${mm}-01`,
    endDate: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
};

export const formatPeriodShortBR = (
  startDate: string,
  endDate: string
): string => {
  const fmt = (d: string) => {
    const [, m, day] = d.slice(0, 10).split('-');
    return `${day}/${m}`;
  };
  return `${fmt(startDate)} – ${fmt(endDate)}`;
};

export const resolveDashboardPeriod = (
  preset: DashboardPeriodPreset,
  options?: { monthKey?: string; startDate?: string; endDate?: string }
): DashboardPeriodFilter => {
  const today = getTodayDateString();
  const currentMonth = getCurrentMonthKey();

  switch (preset) {
    case 'this_month': {
      const range = getMonthRange(currentMonth);
      return {
        preset: 'this_month',
        monthKey: currentMonth,
        ...range,
        label: formatMonthYearBR(currentMonth),
      };
    }
    case 'last_month': {
      const prevMonth = getPreviousMonthKey(currentMonth);
      const range = getMonthRange(prevMonth);
      return {
        preset: 'last_month',
        monthKey: prevMonth,
        ...range,
        label: formatMonthYearBR(prevMonth),
      };
    }
    case 'specific_month': {
      const targetKey = options?.monthKey || currentMonth;
      const range = getMonthRange(targetKey);
      return {
        preset: 'specific_month',
        monthKey: targetKey,
        ...range,
        label: formatMonthYearBR(targetKey),
      };
    }
    case 'last_7_days': {
      const startDate = addDaysToDateString(today, -6);
      return {
        preset: 'last_7_days',
        startDate,
        endDate: today,
        label: `Últimos 7 dias (${formatPeriodShortBR(startDate, today)})`,
      };
    }
    case 'last_3_months': {
      const now = new Date();
      const startDt = new Date(now.getFullYear(), now.getMonth() - 2, 1);
      const startDate = formatLocalDate(startDt);
      const { endDate } = getMonthRange(currentMonth);
      return {
        preset: 'last_3_months',
        startDate,
        endDate,
        label: 'Últimos 3 meses',
      };
    }
    case 'last_6_months': {
      const now = new Date();
      const startDt = new Date(now.getFullYear(), now.getMonth() - 5, 1);
      const startDate = formatLocalDate(startDt);
      const { endDate } = getMonthRange(currentMonth);
      return {
        preset: 'last_6_months',
        startDate,
        endDate,
        label: 'Últimos 6 meses',
      };
    }
    case 'this_year': {
      const year = new Date().getFullYear();
      return {
        preset: 'this_year',
        startDate: `${year}-01-01`,
        endDate: `${year}-12-31`,
        label: `Ano de ${year}`,
      };
    }
    case 'all_time': {
      return {
        preset: 'all_time',
        startDate: '1970-01-01',
        endDate: '2999-12-31',
        label: 'Todo o Período',
      };
    }
    case 'custom': {
      const s = options?.startDate || today;
      const e = options?.endDate || today;
      const startDate = s <= e ? s : e;
      const endDate = s <= e ? e : s;
      return {
        preset: 'custom',
        startDate,
        endDate,
        label: `Personalizado (${formatPeriodShortBR(startDate, endDate)})`,
      };
    }
  }
};

export const getPreviousEquivalentPeriod = (
  period: DashboardPeriodFilter
): { startDate: string; endDate: string } | null => {
  if (period.preset === 'all_time') return null;

  if (period.monthKey) {
    const prevKey = getPreviousMonthKey(period.monthKey);
    return getMonthRange(prevKey);
  }

  const [sy, sm, sd] = period.startDate.split('-').map(Number);
  const [ey, em, ed] = period.endDate.split('-').map(Number);
  const startDt = new Date(sy, sm - 1, sd);
  const endDt = new Date(ey, em - 1, ed);
  const diffDays = Math.max(
    1,
    Math.round((endDt.getTime() - startDt.getTime()) / 86400000) + 1
  );

  const prevEnd = addDaysToDateString(period.startDate, -1);
  const prevStart = addDaysToDateString(prevEnd, -(diffDays - 1));
  return { startDate: prevStart, endDate: prevEnd };
};
