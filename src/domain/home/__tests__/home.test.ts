import { backupState } from '../backupState';
import { forecastHeadline } from '../forecastHeadline';
import { daysWithoutLaunch } from '../staleData';

describe('daysWithoutLaunch', () => {
  const on = (date: string) => ({ date });
  it('conta os dias desde o último lançamento, ignorando parcelas futuras', () => {
    expect(daysWithoutLaunch([on('2026-12-10T09:00'), on('2026-12-15'), on('2027-02-15')], '2026-12-28')).toBe(13);
    expect(daysWithoutLaunch([on('2026-12-28T23:50')], '2026-12-28')).toBe(0);
    expect(daysWithoutLaunch([on('2026-12-31')], '2027-01-02')).toBe(2);
  });
  it('sem lançamento passado não há o que avisar', () => {
    expect(daysWithoutLaunch([], '2026-12-28')).toBeNull();
    expect(daysWithoutLaunch([on('2027-01-10')], '2026-12-28')).toBeNull();
  });
});

describe('forecastHeadline', () => {
  it('uma frase só, do risco mais grave para o mais leve', () => {
    expect(forecastHeadline(['budget_overrun', 'negative_cash'], '2027-01-12')).toEqual({
      text: 'As contas ficam no vermelho em 12/01', tone: 'bad',
    });
    expect(forecastHeadline(['negative_result', 'negative_cash'], null).text).toBe('As contas devem fechar no vermelho');
    expect(forecastHeadline(['budget_overrun', 'negative_result'], null).text).toBe('O mês deve fechar no negativo');
    expect(forecastHeadline(['budget_overrun'], null)).toEqual({ text: 'Os gastos devem passar dos tetos', tone: 'warn' });
    expect(forecastHeadline([], null)).toEqual({ text: 'O mês deve fechar no azul', tone: 'ok' });
  });
});

describe('backupState', () => {
  const now = new Date(2026, 11, 28, 12).getTime();
  const on = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
  it('vale o backup mais recente, da nuvem ou de arquivo', () => {
    expect(backupState([null, null], now)).toEqual({ kind: 'none', days: null });
    expect(backupState([on(1, 10), on(26, 15)], now)).toEqual({ kind: 'ok', days: 1 });
    expect(backupState([on(10, 15), null], now)).toEqual({ kind: 'old', days: 17 });
    expect(backupState(['lixo', null], now).kind).toBe('none');
  });
});
