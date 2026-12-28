import type { Transaction } from '../../../types';
import { eventForDate, SpendingEvent, summarizeEvent } from '../events';

const event = (over: Partial<SpendingEvent> = {}): SpendingEvent => ({
  id: 'e1', name: 'Praia', startDate: '2026-12-20', endDate: '2026-12-29', budget: 1000, color: '#06B6D4', createdAt: 1, ...over,
});
let seq = 0;
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  ({
    id: `t${++seq}`, title: 'x', amount, date: `${date}T12:00`, classification: 'despesa_variavel', categoryId: 'c1',
    categoryName: 'Lazer', categoryIcon: 'beach', categoryColor: '#111', createdAt: seq, eventId: 'e1', ...over,
  }) as Transaction;

describe('eventForDate', () => {
  it('acha o evento do dia, contando o primeiro e o último; em dois ao mesmo tempo, vale o que começou depois', () => {
    const wedding = event({ id: 'e2', startDate: '2026-12-25', endDate: '2026-12-25' });
    const list = [event(), wedding];
    expect(eventForDate(list, '2026-12-19')).toBeNull();
    expect(eventForDate(list, '2026-12-20')?.id).toBe('e1');
    expect(eventForDate(list, '2026-12-29')?.id).toBe('e1');
    expect(eventForDate(list, '2026-12-25')?.id).toBe('e2');
    expect(eventForDate(list, '2026-12-30')).toBeNull();
  });
});

describe('summarizeEvent', () => {
  it('soma só as despesas do evento, inclusive as pagas antes (passagem), por categoria', () => {
    const s = summarizeEvent(event(), [
      tx('2026-11-10', 300, { categoryId: 'c2', categoryName: 'Transporte' }),
      tx('2026-12-21', 100), tx('2026-12-22', 50.5),
      tx('2026-12-22', 999, { eventId: undefined }),
      tx('2026-12-22', 80, { classification: 'receita' }),
    ], '2026-12-22');
    expect(s).toMatchObject({ spentCents: 45050, count: 3, remainingCents: 54950, status: 'active', daysLeft: 8 });
    expect(s.categories.map((c) => [c.name, c.cents])).toEqual([['Transporte', 30000], ['Lazer', 15050]]);
    // R$ 549,50 em 8 dias
    expect(s.perDayCents).toBe(6868);
  });

  it('antes de começar divide pelos dias todos; depois do fim ou estourado, não sugere valor por dia', () => {
    expect(summarizeEvent(event(), [], '2026-12-01')).toMatchObject({ status: 'upcoming', daysLeft: 10, perDayCents: 10000 });
    expect(summarizeEvent(event(), [], '2027-01-02')).toMatchObject({ status: 'finished', daysLeft: 0, perDayCents: null });
    expect(summarizeEvent(event(), [tx('2026-12-21', 1200)], '2026-12-22')).toMatchObject({ remainingCents: -20000, perDayCents: null });
  });

  it('sem orçamento, só acompanha o gasto', () => {
    expect(summarizeEvent(event({ budget: null }), [tx('2026-12-21', 10)], '2026-12-22')).toMatchObject({
      spentCents: 1000, remainingCents: null, perDayCents: null,
    });
  });
});
