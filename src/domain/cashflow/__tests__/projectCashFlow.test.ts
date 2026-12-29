import { buildCashFlowEvents, detectRecurringIncomes, projectCashFlow } from '../projectCashFlow';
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
  title: 'Aluguel',
  amount: 1200,
  categoryId: 'c',
  categoryName: 'Moradia',
  categoryIcon: 'home',
  categoryColor: '#000',
  recurrence: 'mensal',
  dueDay: 10,
  durationMode: 'indeterminada',
  startDate: '2026-01',
  active: true,
  createdAt: 0,
  ...p,
} as FixedExpense);

const cartao: CreditCard = {
  id: 'cc1', name: 'Cartão X', limit: 5000, closingDay: 3, dueDay: 10,
  color: '#000', icon: 'card', isActive: true, createdAt: 0,
};

describe('projectCashFlow', () => {
  it('acumula os eventos dia a dia e acha o dia mais apertado', () => {
    const r = projectCashFlow(100000, '2026-12-15', 5, [
      { date: '2026-12-16', cents: -80000, title: 'Aluguel', kind: 'fixa' },
      { date: '2026-12-18', cents: 50000, title: 'Salário', kind: 'receita' },
    ]);
    expect(r.points).toHaveLength(5);
    expect(r.points.map((p) => p.balanceCents)).toEqual([100000, 20000, 20000, 70000, 70000]);
    expect(r.lowest).toEqual({ date: '2026-12-16', balanceCents: 20000 });
    expect(r.firstNegativeDate).toBeNull();
  });

  it('aponta o primeiro dia negativo e ignora eventos fora da janela', () => {
    const r = projectCashFlow(1000, '2026-12-30', 3, [
      { date: '2026-12-29', cents: -999999, title: 'passado', kind: 'fixa' },
      { date: '2027-01-01', cents: -2000, title: 'Conta', kind: 'fixa' },
      { date: '2027-01-05', cents: -999999, title: 'depois', kind: 'fixa' },
    ]);
    expect(r.points.map((p) => p.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
    expect(r.firstNegativeDate).toBe('2027-01-01');
    expect(r.lowest.balanceCents).toBe(-1000);
  });
});

describe('detectRecurringIncomes', () => {
  it('projeta receita que se repetiu nos 2 últimos meses com o valor mais recente', () => {
    const txs = [
      tx({ title: 'Salário Empresa', amount: 5000, date: '2026-10-05', classification: 'receita' }),
      tx({ title: 'Salário Empresa', amount: 5200, date: '2026-11-05', classification: 'receita' }),
      tx({ title: 'Venda avulsa', amount: 300, date: '2026-11-20', classification: 'receita' }),
    ];
    const events = detectRecurringIncomes(txs, '2026-12-01', '2027-01-31');
    expect(events).toEqual([
      { date: '2026-12-05', cents: 520000, title: 'Salário Empresa', kind: 'receita' },
      { date: '2027-01-05', cents: 520000, title: 'Salário Empresa', kind: 'receita' },
    ]);
  });

  it('não projeta de novo uma receita que já entrou no mês', () => {
    const txs = [
      tx({ title: 'Salário', amount: 5000, date: '2026-11-05', classification: 'receita' }),
      tx({ title: 'Salário', amount: 5000, date: '2026-12-05', classification: 'receita' }),
    ];
    const events = detectRecurringIncomes(txs, '2026-12-15', '2027-01-31');
    expect(events.map((e) => e.date)).toEqual(['2027-01-05']);
  });

  it('projeta cada entrada do mês mais recente quando o mesmo nome entra várias vezes', () => {
    const r = (amount: number, date: string) => tx({ title: 'Salário', amount, date, classification: 'receita' });
    const txs = [
      r(6000, '2026-11-06'), r(700, '2026-11-05'), r(400, '2026-11-05'),
      r(6500, '2026-12-05'), r(750, '2026-12-05'), r(477, '2026-12-05'),
    ];
    const events = detectRecurringIncomes(txs, '2026-12-15', '2027-01-31');
    expect(events.map((e) => [e.date, e.cents])).toEqual([
      ['2027-01-05', 650000], ['2027-01-05', 75000], ['2027-01-05', 47700],
    ]);
  });
});

describe('buildCashFlowEvents', () => {
  it('inclui fixas pendentes no débito, pula as já lançadas e as do crédito', () => {
    const events = buildCashFlowEvents({
      today: '2026-12-01',
      to: '2027-01-31',
      fixedExpenses: [
        fixa({}),
        fixa({ id: 'fe2', title: 'Streaming', amount: 40, paymentMethodName: 'Cartão de Crédito' }),
      ],
      transactions: [tx({ title: 'Aluguel', amount: 1200, date: '2026-12-10', fixedExpenseId: 'fe1', isFixed: true } as Partial<Transaction>)],
      creditCards: [],
      invoicePayments: [],
    });
    expect(events).toEqual([{ date: '2027-01-10', cents: -120000, title: 'Aluguel', kind: 'fixa' }]);
  });

  it('conta fixa ignorada não entra na previsão', () => {
    const src = { today: '2026-12-01', to: '2027-01-31', transactions: [], creditCards: [], invoicePayments: [] };
    const events = buildCashFlowEvents({ ...src, fixedExpenses: [fixa({ skippedDates: ['2026-12-10'] })] });
    expect(events.map((e) => e.date)).toEqual(['2027-01-10']);
  });

  it('inclui o restante das faturas no dia do vencimento', () => {
    const events = buildCashFlowEvents({
      today: '2026-12-05',
      to: '2027-01-31',
      fixedExpenses: [],
      transactions: [
        tx({ amount: 300, date: '2026-12-02', creditCardId: 'cc1' }), // fecha em 03/12, vence 10/12
        tx({ amount: 150, date: '2026-12-20', creditCardId: 'cc1' }), // fecha em 03/01, vence 10/01
      ],
      creditCards: [cartao],
      invoicePayments: [{ id: 'p', creditCardId: 'cc1', invoiceId: 'inv-cc1-2026-12-03', amount: 100, date: '2026-12-04', createdAt: 0 }],
    });
    expect(events).toEqual([
      { date: '2026-12-10', cents: -20000, title: 'Fatura Cartão X', kind: 'fatura' },
      { date: '2027-01-10', cents: -15000, title: 'Fatura Cartão X', kind: 'fatura' },
    ]);
  });
});
