import { detectFixedCandidates, detectFixedPriceIncreases } from '../detectFixed';
import { getOpenInstallments } from '../openInstallments';
import type { CreditCard, FixedExpense, Transaction } from '../../../types';

const tx = (p: Partial<Transaction>): Transaction => ({
  id: p.id ?? Math.random().toString(36),
  title: 'x',
  amount: 10,
  date: '2026-12-01',
  classification: 'despesa_variavel',
  categoryId: 'c',
  categoryName: 'C',
  categoryIcon: 'i',
  categoryColor: '#000',
  createdAt: 0,
  ...p,
} as Transaction);

const fixa = (p: Partial<FixedExpense>): FixedExpense => ({
  id: 'fe1',
  title: 'Academia',
  amount: 100,
  categoryId: 'c',
  categoryName: 'C',
  categoryIcon: 'i',
  categoryColor: '#000',
  recurrence: 'mensal',
  dueDay: 10,
  durationMode: 'indeterminada',
  startDate: '2026-01',
  active: true,
  createdAt: 0,
  ...p,
} as FixedExpense);

describe('detectFixedCandidates', () => {
  const today = '2026-12-15';

  it('sugere gasto com o mesmo nome e valor estável em 3 dos últimos 4 meses', () => {
    const txs = [
      tx({ title: 'Streaming X', amount: 39.9, date: '2026-09-08' }),
      tx({ title: 'streaming x', amount: 39.9, date: '2026-10-08' }),
      tx({ title: 'Streaming X', amount: 41.9, date: '2026-11-09' }),
    ];
    const [c, ...rest] = detectFixedCandidates(txs, [], today);
    expect(rest).toHaveLength(0);
    expect(c).toMatchObject({ title: 'Streaming X', amountCents: 4190, dueDay: 9, months: 3 });
  });

  it('ignora valor instável, parcelas, já-fixas e nome que já é uma fixa', () => {
    const months = ['2026-09-05', '2026-10-05', '2026-11-05'];
    const txs = [
      ...months.map((d, i) => tx({ title: 'Mercado', amount: [300, 120, 510][i], date: d })),
      ...months.map((d) => tx({ title: 'Loja', amount: 50, date: d, installmentGroupId: 'g' })),
      ...months.map((d) => tx({ title: 'Luz', amount: 80, date: d, isFixed: true })),
      ...months.map((d) => tx({ title: 'Academia', amount: 100, date: d })),
      ...months.map((d) => tx({ title: 'Salário', amount: 5000, date: d, classification: 'receita' })),
    ];
    expect(detectFixedCandidates(txs, [fixa({})], today)).toEqual([]);
  });

  it('exige 3 meses distintos (2 no mesmo mês não contam duas vezes)', () => {
    const txs = [
      tx({ title: 'Uber', amount: 20, date: '2026-11-01' }),
      tx({ title: 'Uber', amount: 20, date: '2026-11-15' }),
      tx({ title: 'Uber', amount: 20, date: '2026-10-01' }),
    ];
    expect(detectFixedCandidates(txs, [], today)).toEqual([]);
  });
});

describe('detectFixedPriceIncreases', () => {
  it('avisa quando o último lançamento da fixa veio mais de 5% e mais de R$ 2 acima', () => {
    const txs = [
      tx({ title: 'Academia', amount: 100, date: '2026-10-10', fixedExpenseId: 'fe1', isFixed: true }),
      tx({ title: 'Academia', amount: 110, date: '2026-11-10', fixedExpenseId: 'fe1', isFixed: true }),
    ];
    expect(detectFixedPriceIncreases(txs, [fixa({})])).toEqual([
      { fixedExpenseId: 'fe1', title: 'Academia', previousCents: 10000, currentCents: 11000, date: '2026-11-10' },
    ]);
  });

  it('não avisa aumento pequeno (R$ 1,50 em R$ 20 é > 5% mas < R$ 2)', () => {
    const txs = [tx({ amount: 21.5, date: '2026-11-10', fixedExpenseId: 'fe1', isFixed: true })];
    expect(detectFixedPriceIncreases(txs, [fixa({ amount: 20 })])).toEqual([]);
  });
});

describe('getOpenInstallments', () => {
  const card: CreditCard = {
    id: 'cc1', name: 'Cartão', limit: 5000, closingDay: 3, dueDay: 10, color: '#000', isActive: true,
  } as CreditCard;

  it('soma parcelas ainda não vencidas pelo mês de vencimento da fatura', () => {
    const p = (n: number, date: string) =>
      tx({ title: 'TV', amount: 333.33, date, creditCardId: 'cc1', installmentGroupId: 'g1', installmentNumber: n, totalInstallments: 3 });
    const txs = [p(1, '2026-11-20'), p(2, '2026-12-20'), p(3, '2027-01-20'), tx({ title: 'Avulsa', amount: 50, date: '2026-12-20', creditCardId: 'cc1' })];
    const r = getOpenInstallments(txs, [card], '2026-12-15');
    // Parcela 1 (fecha 03/12, vence 10/12) já venceu; 2 vence 10/01; 3 vence 10/02
    expect(r.totalCents).toBe(66666);
    expect(r.months).toEqual([
      { month: '2027-01', cents: 33333 },
      { month: '2027-02', cents: 33333 },
    ]);
    expect(r.groups).toEqual([{ groupId: 'g1', title: 'TV', remaining: 2, total: 3, remainingCents: 66666 }]);
  });
});
