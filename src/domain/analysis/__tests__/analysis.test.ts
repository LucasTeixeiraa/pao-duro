import { FixedExpense, Transaction } from '../../../types';
import { getCommitmentShare } from '../commitmentShare';
import { getHabits } from '../habits';
import { compareMonth } from '../monthComparison';
import { getMonthPace } from '../monthPace';
import { daysInMonth, monthsEndingAt, shiftMonth } from '../months';
import { findSavingOpportunities, monthlyAverages, simulateCut } from '../savingOpportunities';
import { getSavingsRates, getTrend } from '../trend';
import { AnalysisTx, toAnalysisTxs } from '../types';

const tx = (date: string, cents: number, over: Partial<AnalysisTx> = {}): AnalysisTx => ({
  date, cents, kind: 'expense', isFixed: false,
  categoryId: 'food', categoryName: 'Alimentação', color: '#111111', icon: 'restaurant', subcategory: 'Restaurante', ...over,
});
/** Um lançamento por mês, do mais antigo ao mais novo, terminando em `end`. */
const monthly = (end: string, cents: number[], over: Partial<AnalysisTx> = {}) =>
  monthsEndingAt(end, cents.length).flatMap((m, i) => (cents[i] ? [tx(`${m}-10`, cents[i], over)] : []));

describe('meses', () => {
  it('anda para trás e para a frente virando o ano', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-11', 3)).toBe('2027-02');
    expect(monthsEndingAt('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02']);
    expect(daysInMonth('2028-02')).toBe(29);
  });
});

describe('toAnalysisTxs', () => {
  const base = {
    id: '1', title: 'x', amount: 100.1, date: '2026-12-01T10:00', categoryId: 'c', categoryName: 'C', categoryIcon: 'i',
    categoryColor: '#000000', createdAt: 1, isShared: true, customMyWeightPct: 25,
  } as unknown as Transaction;

  it('só receitas e despesas; ajuste de saldo e transferência ficam de fora', () => {
    const list = (['receita', 'despesa_fixa', 'despesa_variavel', 'ajuste_saldo', 'transferencia_interna'] as const).map(
      (classification) => ({ ...base, classification }) as unknown as Transaction
    );
    expect(toAnalysisTxs(list, null).map((t) => [t.kind, t.isFixed, t.cents])).toEqual([
      ['income', false, 10010], ['expense', true, 10010], ['expense', false, 10010],
    ]);
  });

  it('na visão "Sua parte", o gasto dividido conta só o percentual do usuário', () => {
    const shared = { ...base, classification: 'despesa_variavel' } as unknown as Transaction;
    expect(toAnalysisTxs([shared], 60)[0].cents).toBe(2503);
    expect(toAnalysisTxs([{ ...shared, customMyWeightPct: undefined }], 60)[0].cents).toBe(6006);
    expect(toAnalysisTxs([{ ...shared, isShared: false }], 60)[0].cents).toBe(10010);
  });
});

describe('onde economizar', () => {
  // 6 meses de R$ 200 e os 3 últimos completos em R$ 300, 320 e 340
  const history = monthly('2026-11', [20000, 20000, 20000, 20000, 20000, 20000, 30000, 32000, 34000]);

  it('compara os 3 últimos meses completos com o mês típico e projeta o ano', () => {
    const { items, totalCents, hasHistory } = findSavingOpportunities(history, '2026-11');
    expect(hasHistory).toBe(true);
    expect(items).toEqual([
      expect.objectContaining({
        categoryId: 'food', subcategory: 'Restaurante',
        typicalCents: 20000, recentCents: 32000, excessCents: 12000, yearlyCents: 144000,
      }),
    ]);
    expect(totalCents).toBe(12000);
  });

  it('um mês fora da curva não vira sugestão', () => {
    const spike = monthly('2026-11', [20000, 20000, 20000, 20000, 20000, 20000, 20000, 90000, 20000]);
    expect(findSavingOpportunities(spike, '2026-11').items).toEqual([]);
  });

  it('diferença pequena, gasto fixo e receita não contam', () => {
    const small = monthly('2026-11', [1000, 1000, 1000, 1000, 1000, 1000, 2500, 2500, 2500]);
    const fixed = history.map((t) => ({ ...t, isFixed: true }));
    const income = history.map((t) => ({ ...t, kind: 'income' as const }));
    expect(findSavingOpportunities([...small], '2026-11').items).toEqual([]);
    expect(findSavingOpportunities(fixed, '2026-11').items).toEqual([]);
    expect(findSavingOpportunities(income, '2026-11').items).toEqual([]);
  });

  it('gasto de viagem ou evento não é hábito: fica fora das sugestões, das médias e do dia da semana', () => {
    const trip = history.map((t) => ({ ...t, isEvent: true }));
    expect(findSavingOpportunities(trip, '2026-11').items).toEqual([]);
    expect(monthlyAverages(trip, '2026-11')).toEqual([]);
    expect(getHabits([{ ...tx('2026-12-10', 1000), isEvent: true }], '2026-12-10', 7).small.count).toBe(0);
  });

  it('gasto novo e repetido aparece, com o típico em zero', () => {
    const base = monthly('2026-11', Array(9).fill(10000));
    const recent = monthly('2026-11', [5000, 5000, 5000], { subcategory: 'Lanches' });
    expect(findSavingOpportunities([...base, ...recent], '2026-11').items).toEqual([
      expect.objectContaining({ subcategory: 'Lanches', typicalCents: 0, excessCents: 5000 }),
    ]);
  });

  it('com menos de 3 meses de histórico antes dos recentes, avisa que ainda não dá', () => {
    expect(findSavingOpportunities(monthly('2026-11', [20000, 20000, 30000, 30000, 30000]), '2026-11')).toMatchObject({
      hasHistory: false, items: [],
    });
  });

  it('médias por categoria para o simulador, da maior para a menor', () => {
    const other = monthly('2026-11', [9000, 0, 0], { categoryId: 'fun', categoryName: 'Lazer', subcategory: null });
    expect(monthlyAverages([...history, ...other], '2026-11').map((a) => [a.categoryId, a.averageCents])).toEqual([
      ['food', 32000], ['fun', 3000],
    ]);
    expect(simulateCut(32000, 20)).toEqual({ monthlyCents: 6400, yearlyCents: 76800 });
  });
});

describe('o que mudou no mês', () => {
  it('mês em andamento compara só até o mesmo dia dos outros meses', () => {
    const list = [
      tx('2025-12-05', 7000), tx('2026-10-05', 10000), tx('2026-10-25', 50000),
      tx('2026-11-05', 20000), tx('2026-12-05', 30000),
    ];
    const result = compareMonth(list, '2026-12', '2026-12-10');
    expect(result.cutoffDay).toBe(10);
    // Média dos 6 meses anteriores com dados desde dez/2025: (10000 + 20000) / 6
    expect(result.rows).toEqual([
      expect.objectContaining({ categoryId: 'food', currentCents: 30000, averageCents: 5000, diffCents: 25000, lastYearCents: 7000 }),
    ]);
    expect(result.total).toMatchObject({ currentCents: 30000, averageCents: 5000, lastYearCents: 7000 });
  });

  it('a média usa só os meses desde o primeiro lançamento, e a maior diferença vem primeiro', () => {
    const list = [
      ...monthly('2026-11', [10000, 10000]),
      ...monthly('2026-11', [40000, 40000], { categoryId: 'home', categoryName: 'Moradia' }),
    ];
    const result = compareMonth(list, '2026-11', '2026-12-10');
    expect(result.cutoffDay).toBeNull();
    expect(result.rows.map((r) => [r.categoryId, r.averageCents, r.diffCents, r.lastYearCents])).toEqual([
      ['food', 10000, 0, null], ['home', 40000, 0, null],
    ]);
    const gone = compareMonth(monthly('2026-10', [10000, 10000]), '2026-11', '2026-12-10');
    expect(gone.rows[0]).toMatchObject({ currentCents: 0, diffCents: -10000 });
  });

  it('sem meses anteriores não há com o que comparar', () => {
    expect(compareMonth([tx('2026-12-05', 100)], '2026-12', '2026-12-10').hasHistory).toBe(false);
  });
});

describe('ritmo do mês', () => {
  it('acumula dia a dia e compara com a média dos meses anteriores no mesmo dia', () => {
    const list = [
      tx('2026-10-01', 1000), tx('2026-10-31', 3000), tx('2026-11-03', 5000),
      tx('2026-12-02', 4000), tx('2026-12-04', 1000),
    ];
    const pace = getMonthPace(list, '2026-12', '2026-12-04');
    expect(pace.current).toEqual([0, 4000, 4000, 5000]);
    expect(pace.typical).toHaveLength(31);
    expect(pace.typical.slice(0, 4)).toEqual([500, 500, 3000, 3000]);
    expect(pace.typical[30]).toBe(4500);
    expect(pace.diffCents).toBe(2000);
  });

  it('mês encerrado mostra os dias todos; sem histórico, sem típico', () => {
    const pace = getMonthPace([tx('2026-11-03', 5000)], '2026-11', '2026-12-04');
    expect(pace.current).toHaveLength(30);
    expect(pace.typical).toEqual([]);
    expect(pace.diffCents).toBeNull();
  });
});

describe('tendência e taxa de poupança', () => {
  const list = [
    ...monthly('2026-12', [10000, 20000, 30000]),
    ...monthly('2026-12', [40000, 40000, 40000], { kind: 'income', categoryId: 'pay' }),
  ];
  it('uma linha por mês, com zero nos meses vazios, filtrando por categoria', () => {
    expect(getTrend(list, '2026-12', 4).map((m) => [m.month, m.expenseCents, m.incomeCents])).toEqual([
      ['2026-09', 0, 0], ['2026-10', 10000, 40000], ['2026-11', 20000, 40000], ['2026-12', 30000, 40000],
    ]);
    expect(getTrend(list, '2026-12', 2, 'outra').map((m) => m.expenseCents)).toEqual([0, 0]);
  });
  it('taxa suavizada em 3 meses; sem renda no período fica sem taxa', () => {
    const rates = getSavingsRates(list, '2026-12', 4);
    expect(rates.map((r) => r.pct)).toEqual([null, 75, 62.5, 50]);
  });
});

describe('hábitos', () => {
  it('média por dia da semana e gastos pequenos no período', () => {
    // 2026-12-27 é domingo; em 14 dias cada dia da semana aparece 2 vezes
    const list = [tx('2026-12-27', 10000), tx('2026-12-20', 2000), tx('2026-12-21', 3000), tx('2026-12-01', 99999)];
    const habits = getHabits(list, '2026-12-27', 14);
    expect(habits.weekdays[0]).toBe(6000);
    expect(habits.weekdays[1]).toBe(1500);
    expect(habits.small).toEqual({ count: 2, totalCents: 5000 });
  });
});

describe('compromissos', () => {
  const fixed = (over: Partial<FixedExpense>) =>
    ({ id: 'f', title: 'F', amount: 100, recurrence: 'mensal', active: true, categoryColor: '#111111', ...over }) as FixedExpense;

  it('custo anual por recorrência e fatia da renda; pausadas não contam', () => {
    const share = getCommitmentShare(
      [
        fixed({ id: 'a', amount: 50 }),
        fixed({ id: 'b', amount: 1200, recurrence: 'anual' }),
        fixed({ id: 'c', amount: 10, recurrence: 'semanal' }),
        fixed({ id: 'd', amount: 90, recurrence: 'personalizada', customIntervalMonths: 3 }),
        fixed({ id: 'e', amount: 999, active: false }),
      ],
      100000
    );
    expect(share.items.map((i) => [i.id, i.yearlyCents])).toEqual([['b', 120000], ['a', 60000], ['c', 52000], ['d', 36000]]);
    expect(share.yearlyCents).toBe(268000);
    expect(share.monthlyCents).toBe(22333);
    expect(share.incomePct).toBeCloseTo(22.33, 1);
    expect(getCommitmentShare([fixed({})], 0).incomePct).toBeNull();
  });
});
