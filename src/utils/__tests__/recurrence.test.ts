import type { FixedExpense } from '../../types';
import {
  getNextPendingDueDate, getOccurrenceWindow, getPendingDueDates, getSkipDates, getSkipsOf, isDueDateLaunched, isDueDateResolved, isDueDateSkipped,
} from '../recurrence';

const fixa = (over: Partial<FixedExpense> = {}): FixedExpense => ({
  id: 'fx', title: 'Psicóloga', amount: 200, categoryId: 'c', categoryName: 'Saúde', categoryIcon: 'x', categoryColor: '#111111',
  recurrence: 'mensal', dueDay: 10, durationMode: 'indeterminada', startDate: '2026-01', active: true, createdAt: 0, ...over,
});
const none = new Map<string, string[]>();
const pending = (fe: FixedExpense, from: string, to: string, launched = none) => getPendingDueDates(fe, from, to, launched);

describe('vencimento ignorado', () => {
  it('mensal: some só o mês ignorado, e não conta como lançado', () => {
    const fe = fixa({ skippedDates: ['2026-12-10'] });
    expect(pending(fe, '2026-11-01', '2027-01-31')).toEqual(['2026-11-10', '2027-01-10']);
    expect(isDueDateResolved(fe, '2026-12-10', [])).toBe(true);
    expect(isDueDateSkipped(fe, '2026-12-10')).toBe(true);
    expect(isDueDateLaunched(fe, '2026-12-10', [])).toBe(false);
  });

  it('mudar o dia do vencimento não traz de volta a cobrança ignorada', () => {
    const fe = fixa({ dueDay: 25, skippedDates: ['2026-11-10', '2026-12-10'] });
    expect(pending(fe, '2026-12-01', '2027-01-31')).toEqual(['2027-01-25']);
    // Desfazer devolve a data que está gravada, não a nova
    expect(getSkipsOf(fe, '2026-12-25')).toEqual(['2026-12-10']);
  });

  it('semanal e quinzenal: só aquela cobrança, as vizinhas continuam', () => {
    // Âncora em 01/12: 01, 08, 15, 22, 29
    const weekly = fixa({ recurrence: 'semanal', dueDay: 1, startDate: '2026-12', skippedDates: ['2026-12-15'] });
    expect(pending(weekly, '2026-12-01', '2026-12-31')).toEqual(['2026-12-01', '2026-12-08', '2026-12-22', '2026-12-29']);
    const biweekly = fixa({ recurrence: 'quinzenal', dueDay: 1, startDate: '2026-12', skippedDates: ['2026-12-16'] });
    expect(pending(biweekly, '2026-12-01', '2026-12-31')).toEqual(['2026-12-01', '2026-12-31']);
  });

  it('anual: ignora este ano e a próxima é no ano que vem', () => {
    const fe = fixa({ recurrence: 'anual', startDate: '2025-12', skippedDates: ['2026-12-10'] });
    expect(getNextPendingDueDate(fe, '2026-12-05', none)).toBe('2027-12-10');
  });

  it('lançada e ignorada ao mesmo tempo aparece como lançada', () => {
    const fe = fixa({ skippedDates: ['2026-12-10'] });
    expect(isDueDateLaunched(fe, '2026-12-10', ['2026-12-09'])).toBe(true);
    expect(isDueDateResolved(fe, '2026-12-10', ['2026-12-09'])).toBe(true);
  });
});

describe('getNextPendingDueDate', () => {
  it('a atrasada do mês vem antes; lançada, pula para a seguinte; pausada não tem próxima', () => {
    expect(getNextPendingDueDate(fixa(), '2026-12-20', none)).toBe('2026-12-10');
    expect(getNextPendingDueDate(fixa(), '2026-12-20', new Map([['fx', ['2026-12-11']]]))).toBe('2027-01-10');
    expect(getNextPendingDueDate(fixa({ active: false }), '2026-12-20', none)).toBeNull();
    expect(getNextPendingDueDate(fixa({ durationMode: 'meses', durationMonths: 2 }), '2026-12-20', none)).toBeNull();
  });
});

describe('getSkipDates', () => {
  const weekly = fixa({ recurrence: 'semanal', dueDay: 1, startDate: '2026-12' });

  it('só esta', () => {
    expect(getSkipDates(weekly, '2026-12-08', '2026-12-08', none)).toEqual(['2026-12-08']);
  });

  it('férias: todas até a data, menos as já lançadas ou ignoradas', () => {
    const launched = new Map([['fx', ['2026-12-15']]]);
    const fe = { ...weekly, skippedDates: ['2026-12-22'] };
    expect(getSkipDates(fe, '2026-12-08', '2027-01-06', launched)).toEqual(['2026-12-08', '2026-12-29', '2027-01-05']);
    expect(getSkipDates(fixa(), '2026-12-10', '2027-02-20', none)).toEqual(['2026-12-10', '2027-01-10', '2027-02-10']);
  });

  it('data antes do vencimento ainda ignora a cobrança escolhida', () => {
    expect(getSkipDates(weekly, '2026-12-08', '2026-12-01', none)).toEqual(['2026-12-08']);
  });
});

describe('getOccurrenceWindow', () => {
  it('toda data da janela conta como aquela cobrança, e as vizinhas não', () => {
    const cases: [FixedExpense, string, string, string][] = [
      [fixa(), '2026-12-10', '2026-12-01', '2026-12-31'],
      [fixa({ recurrence: 'semanal', dueDay: 1, startDate: '2026-12' }), '2026-12-08', '2026-12-05', '2026-12-11'],
      [fixa({ recurrence: 'quinzenal', dueDay: 1, startDate: '2026-12' }), '2026-12-16', '2026-12-09', '2026-12-23'],
    ];
    for (const [fe, due, from, to] of cases) {
      expect(getOccurrenceWindow(fe, due)).toEqual({ from, to });
      expect(isDueDateLaunched(fe, due, [from])).toBe(true);
      expect(isDueDateLaunched(fe, due, [to])).toBe(true);
    }
    const [weekly] = cases[1];
    expect(isDueDateLaunched(weekly, '2026-12-08', ['2026-12-04'])).toBe(false);
    expect(isDueDateLaunched(weekly, '2026-12-08', ['2026-12-12'])).toBe(false);
  });
});
