import type { Transaction } from '../../../types';
import { buildWeeklyReview, reviewWeek, shouldOfferReview } from '../weeklyReview';

let seq = 0;
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  ({
    id: `t${++seq}`, title: 'Mercado', amount, date: `${date}T12:00`, classification: 'despesa_variavel',
    categoryId: 'c1', categoryName: 'Alimentação', categoryIcon: 'restaurant', categoryColor: '#111',
    subcategory: 'Mercado', createdAt: seq, ...over,
  }) as Transaction;

describe('reviewWeek', () => {
  it('é a última semana encerrada, de segunda a domingo; no domingo já vale a que termina hoje', () => {
    // 28/12/2026 é segunda
    expect(reviewWeek('2026-12-28')).toEqual({ start: '2026-12-21', end: '2026-12-27' });
    expect(reviewWeek('2026-12-27')).toEqual({ start: '2026-12-21', end: '2026-12-27' });
    expect(reviewWeek('2026-12-26')).toEqual({ start: '2026-12-14', end: '2026-12-20' });
    // Virada do ano
    expect(reviewWeek('2027-01-04')).toEqual({ start: '2026-12-28', end: '2027-01-03' });
  });
});

describe('shouldOfferReview', () => {
  const history = [tx('2026-12-01', 10)];
  it('sugere de domingo a quarta, uma vez, e só com lançamentos de antes da semana', () => {
    expect(shouldOfferReview({ today: '2026-12-27', doneEnd: null, transactions: history })).toBe(true);
    expect(shouldOfferReview({ today: '2026-12-30', doneEnd: '2026-12-20', transactions: history })).toBe(true);
    expect(shouldOfferReview({ today: '2026-12-31', doneEnd: null, transactions: history })).toBe(false);
    expect(shouldOfferReview({ today: '2026-12-28', doneEnd: '2026-12-27', transactions: history })).toBe(false);
    expect(shouldOfferReview({ today: '2026-12-28', doneEnd: null, transactions: [tx('2026-12-23', 10)] })).toBe(false);
    expect(shouldOfferReview({ today: '2026-12-28', doneEnd: null, transactions: [] })).toBe(false);
  });
});

describe('buildWeeklyReview', () => {
  const today = '2026-12-28';
  /** Um mercado de R$ 100 por semana nas 8 semanas anteriores */
  const usual = ['10-28', '11-04', '11-11', '11-18', '11-25', '12-02', '12-09', '12-16'].map((d) => tx(`2026-${d}`, 100));

  it('soma a semana por dia, aponta os dias sem lançar e compara com a média das anteriores', () => {
    const review = buildWeeklyReview([...usual, tx('2026-12-21', 30), tx('2026-12-23', 40)], today);
    expect(review.totalCents).toBe(7000);
    expect(review.averageCents).toBe(10000);
    expect(review.days).toHaveLength(7);
    expect(review.days[0]).toEqual({ date: '2026-12-21', cents: 3000, hasLaunch: true });
    expect(review.emptyDays).toEqual(['2026-12-22', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
  });

  it('receita conta como dia lançado, mas não entra no gasto; transferência e ajuste não contam', () => {
    const review = buildWeeklyReview(
      [
        tx('2026-12-21', 5000, { classification: 'receita' }),
        tx('2026-12-22', 80, { classification: 'transferencia_interna' }),
        tx('2026-12-23', 90, { classification: 'ajuste_saldo' }),
      ],
      today
    );
    expect(review.totalCents).toBe(0);
    expect(review.emptyDays).not.toContain('2026-12-21');
    expect(review.averageCents).toBeNull();
  });

  it('sem 4 semanas de histórico não inventa média', () => {
    expect(buildWeeklyReview([tx('2026-12-16', 100), tx('2026-12-21', 30)], today).averageCents).toBeNull();
  });

  it('gasto bem acima do normal da subcategoria entra em "fora do normal"; o comum e a fixa não', () => {
    const big = tx('2026-12-24', 380, { title: 'Ceia' });
    const review = buildWeeklyReview(
      [...usual, big, tx('2026-12-22', 120), tx('2026-12-23', 900, { classification: 'despesa_fixa' })],
      today
    );
    expect(review.unusual.map((u) => [u.transaction.id, u.reason, u.typicalCents])).toEqual([[big.id, 'high', 10000]]);
  });

  it('valor baixo não vira alerta, mesmo sendo várias vezes o normal', () => {
    const coffee = ['11-02', '11-09', '11-16', '11-23', '11-30'].map((d) => tx(`2026-${d}`, 5, { subcategory: 'Café' }));
    expect(buildWeeklyReview([...coffee, tx('2026-12-22', 30, { subcategory: 'Café' })], today).unusual).toEqual([]);
  });

  it('mesmo nome e valor no mesmo dia ou no dia seguinte: pergunta se foi lançado duas vezes', () => {
    const first = tx('2026-12-22', 57.9, { title: 'Posto Avenida' });
    const second = tx('2026-12-23', 57.9, { title: 'posto avenida ' });
    const review = buildWeeklyReview([...usual, first, second, tx('2026-12-25', 57.9, { title: 'Posto Avenida' })], today);
    expect(review.unusual.map((u) => [u.transaction.id, u.reason])).toEqual([[second.id, 'repeated']]);
  });

  it('gasto da casa pago com dinheiro já recebido não soma de novo', () => {
    const review = buildWeeklyReview(
      [tx('2026-12-21', 50, { isShared: true, paidBy: 'partner', houseFunding: 'received' }), tx('2026-12-22', 20)],
      today
    );
    expect(review.totalCents).toBe(2000);
  });

  it('gasto de viagem não é "fora do normal" nem puxa o normal para cima; repetido continua avisando', () => {
    const high = tx('2026-12-22', 900, { eventId: 'e1' });
    expect(buildWeeklyReview([...usual, high], today).unusual).toEqual([]);
    expect(buildWeeklyReview([...usual, high], today).totalCents).toBe(90000);
    const trips = usual.map((t) => ({ ...t, id: `${t.id}e`, amount: 900, eventId: 'e1' }));
    expect(buildWeeklyReview([...usual, ...trips, tx('2026-12-22', 900)], today).unusual.map((u) => u.typicalCents)).toEqual([10000]);
    const twin = tx('2026-12-22', 900, { eventId: 'e1' });
    expect(buildWeeklyReview([...usual, high, twin], today).unusual.map((u) => u.reason)).toEqual(['repeated']);
  });
});
