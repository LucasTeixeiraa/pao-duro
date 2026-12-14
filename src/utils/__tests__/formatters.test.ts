import { getLocalDateISO, monthKeyOfDate } from '../formatters';

describe('getLocalDateISO', () => {
  it('usa o dia civil local, não o UTC (22h no Brasil ainda é o mesmo dia)', () => {
    // Date local: 25/11/2026 23:30 — em UTC-3 o toISOString já seria 26/11
    expect(getLocalDateISO(new Date(2026, 10, 25, 23, 30))).toBe('2026-11-25');
    expect(getLocalDateISO(new Date(2026, 0, 1, 0, 0))).toBe('2026-01-01');
  });
});

describe('monthKeyOfDate', () => {
  it('extrai o mês da data escolhida (data ou data e hora)', () => {
    expect(monthKeyOfDate('2026-12-05T10:00')).toBe('2026-12');
    expect(monthKeyOfDate('2027-01-31')).toBe('2027-01');
  });
});
