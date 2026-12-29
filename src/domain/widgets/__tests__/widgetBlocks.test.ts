import type { Account, Category, CreditCard, SavingsGoal, Transaction } from '../../../types';
import { colors } from '../../../theme/colors';
import { accountsBlock, budgetsBlock, cardsBlock, monthBlock, spentByBudget, vaultsBlock, WidgetCard, widgetCards } from '../widgetBlocks';

const show = (value: number) => `R$ ${value.toFixed(2).replace('.', ',')}`;

const account = (over: Partial<Account>): Account => ({
  id: 'a', name: 'Conta', type: 'checking', balance: 0, color: '#111111', icon: 'x', isFavorite: false, isActive: true, order: 0, createdAt: 0, ...over,
});
const goal = (over: Partial<SavingsGoal>): SavingsGoal => ({
  id: 'g', name: 'Viagem', targetAmount: 1000, currentAmount: 250, color: '#222222', icon: 'x', isCompleted: false, createdAt: 0, ...over,
});

describe('accountsBlock', () => {
  const accounts = [
    account({ id: 'cc', name: 'Conta Corrente', balance: 1200.1, order: 1 }),
    account({ id: 'inv', name: 'Reserva', type: 'investment', balance: 5000, order: 0 }),
    account({ id: 'vale', name: 'Vale', type: 'voucher', balance: 300.2, order: 2 }),
    account({ id: 'old', name: 'Antiga', balance: 99, isActive: false }),
  ];

  it('lista as contas ativas na ordem da Carteira: favorita primeiro, investimento por último e apagado', () => {
    const block = accountsBlock(accounts, show);
    expect(block.items.map((i) => [i.id, i.value])).toEqual([
      ['cc', 'R$ 1200,10'], ['vale', 'R$ 300,20'], ['inv', 'R$ 5000,00'],
    ]);
    expect(block.items.map((i) => i.valueColor)).toEqual([undefined, undefined, colors.textSecondary]);
    const favorite = accountsBlock(accounts.map((a) => (a.id === 'vale' ? { ...a, isFavorite: true } : a)), show);
    expect(favorite.items[0].id).toBe('vale');
  });

  it('o total é o mesmo do Início: sem investimentos', () => {
    expect(accountsBlock(accounts, show).headline).toBe('R$ 1500,30');
  });

  it('saldo negativo fica em vermelho e sem conta ensina o que fazer', () => {
    expect(accountsBlock([account({ balance: -10 })], show).items[0].valueColor).toBe(colors.expense);
    expect(accountsBlock([], show)).toMatchObject({ items: [], empty: 'Crie uma conta na Carteira' });
  });
});

describe('monthBlock', () => {
  it('gastou, ganhou e saldo, com a parte da renda que já foi', () => {
    const block = monthBlock({ monthKey: '2026-12', income: 4000, expense: 3000 }, '2026-12-28', show, false);
    expect(block).toMatchObject({
      title: 'dezembro', income: 'R$ 4000,00', expense: 'R$ 3000,00', balance: 'R$ 1000,00', progress: 75, empty: null,
    });
    expect(block.balanceColor).toBe(colors.income);
  });

  it('gastou mais do que ganhou', () => {
    const block = monthBlock({ monthKey: '2026-12', income: 1000, expense: 1500.5 }, '2026-12-28', show, false);
    expect(block).toMatchObject({ balance: 'R$ -500,50', progress: 100, balanceColor: colors.expense });
  });

  it('sem receita não há porcentagem; mês novo pede para abrir o app; privacidade tira a barra', () => {
    expect(monthBlock({ monthKey: '2026-12', income: 0, expense: 50 }, '2026-12-28', show, false).progress).toBeNull();
    expect(monthBlock({ monthKey: '2026-12', income: 10, expense: 5 }, '2027-01-02', show, false)).toMatchObject({
      title: 'janeiro', empty: 'Mês novo: abra o app', progress: null, income: null, balance: null,
    });
    expect(monthBlock({ monthKey: '2026-12', income: 10, expense: 5 }, '2026-12-28', show, true).progress).toBeNull();
  });
});

describe('cardsBlock', () => {
  const cards: WidgetCard[] = [
    { id: 'roxo', name: 'Roxo', color: '#8A05BE', usedPct: 42.4, invoice: { amount: 900, dueDate: '2027-01-10', closed: false } },
    { id: 'azul', name: 'Azul', color: '#0055AA', usedPct: 91, invoice: { amount: 120.5, dueDate: '2026-12-29', closed: true } },
    { id: 'novo', name: 'Novo', color: '#333333', usedPct: 0, invoice: null },
  ];

  it('a que vence antes vem primeiro; sem fatura vai para o fim', () => {
    const block = cardsBlock(cards, '2026-12-28', show, false);
    expect(block.items.map((i) => [i.id, i.value, i.caption])).toEqual([
      ['azul', 'R$ 120,50', 'Vence amanhã · 91% do limite'],
      ['roxo', 'R$ 900,00', 'Aberta · dia 10/01 · 42% do limite'],
      ['novo', 'R$ 0,00', 'Nada a pagar'],
    ]);
    expect(block.headline).toBe('R$ 1020,50');
    expect(block.items[0]).toMatchObject({ progress: 91, progressColor: colors.expense, dot: '#0055AA' });
  });

  it('com valores ocultos, nem o limite usado sai do app', () => {
    const [first] = cardsBlock(cards, '2026-12-28', () => 'R$ ••••••', true).items;
    expect(first.caption).toBe('Vence amanhã');
    expect(first.progress).toBeNull();
  });
});

describe('vaultsBlock', () => {
  it('quanto juntou, a meta e a barra; concluída sai da lista', () => {
    const block = vaultsBlock([goal({}), goal({ id: 'done', isCompleted: true }), goal({ id: 'livre', targetAmount: 0, currentAmount: 80 })], show, false);
    expect(block.items.map((i) => [i.id, i.value, i.caption, i.progress])).toEqual([
      ['g', 'R$ 250,00', '25% de R$ 1000,00', 25],
      ['livre', 'R$ 80,00', 'Sem meta', null],
    ]);
    // O total das caixinhas é o do Início: conta também as concluídas
    expect(block.headline).toBe('R$ 580,00');
    expect(vaultsBlock([goal({})], () => 'R$ ••••••', true).items[0]).toMatchObject({ caption: undefined, progress: null });
    expect(vaultsBlock([], show, false).empty).toBe('Crie uma caixinha na Carteira');
  });
});

describe('budgetsBlock', () => {
  const cat = (id: string, name: string, budgetLimit?: number) => ({ id, name, color: '#00AA00', budgetLimit }) as Category;
  const tx = (categoryId: string, amount: number, date = '2026-12-10', over: Partial<Transaction> = {}) =>
    ({ categoryId, amount, date, classification: 'despesa_variavel', ...over }) as Transaction;

  it('soma só as despesas do mês, por categoria com teto', () => {
    const spent = spentByBudget(
      [cat('m', 'Mercado', 500), cat('l', 'Lazer', 100), cat('x', 'Sem teto')],
      [tx('m', 100.1), tx('m', 100.2), tx('m', 999, '2026-11-30'), tx('l', 95), tx('x', 10), tx('m', 50, '2026-12-11', { classification: 'receita' })],
      '2026-12'
    );
    expect(spent.map((b) => [b.id, b.spent, b.limit])).toEqual([['m', 200.3, 500], ['l', 95, 100]]);
  });

  it('a mais apertada primeiro, com quanto resta', () => {
    const budgets = [
      { id: 'm', name: 'Mercado', color: '#1', spent: 200, limit: 500 },
      { id: 'l', name: 'Lazer', color: '#2', spent: 95, limit: 100 },
      { id: 'r', name: 'Restaurante', color: '#3', spent: 130, limit: 100 },
    ];
    const block = budgetsBlock({ monthKey: '2026-12', budgets }, '2026-12-28', show, false);
    expect(block.items.map((i) => [i.id, i.value, i.caption, i.progress, i.progressColor])).toEqual([
      ['r', '130%', 'Passou R$ 30,00', 100, colors.expense],
      ['l', '95%', 'Restam R$ 5,00', 95, colors.warning],
      ['m', '40%', 'Restam R$ 300,00', 40, colors.primary],
    ]);
  });

  it('mês novo começa do zero; oculto não mostra porcentagem; sem teto ensina onde criar', () => {
    const month = { monthKey: '2026-12', budgets: [{ id: 'm', name: 'Mercado', color: '#1', spent: 200, limit: 500 }] };
    expect(budgetsBlock(month, '2027-01-03', show, false).items[0]).toMatchObject({ value: '0%', caption: 'Restam R$ 500,00' });
    const hidden = budgetsBlock(month, '2026-12-28', () => 'R$ ••••••', true).items[0];
    expect(hidden).toMatchObject({ value: '••', caption: undefined, progress: null });
    expect(budgetsBlock({ monthKey: '2026-12', budgets: [] }, '2026-12-28', show, false).empty).toBe('Defina um teto no Planejar');
  });
});

describe('widgetCards', () => {
  beforeAll(() => jest.useFakeTimers({ now: new Date(2026, 11, 20, 12) }));
  afterAll(() => jest.useRealTimers());

  const card = (over: Partial<CreditCard>): CreditCard =>
    ({ id: 'nu', name: 'Nu', color: '#333333', limit: 1000, closingDay: 25, dueDay: 5, isActive: true, ...over }) as CreditCard;
  const buy = { id: 't', date: '2026-12-10', amount: 400, classification: 'despesa_variavel', creditCardId: 'nu', paymentMethodName: 'Crédito' } as Transaction;

  it('mostra a fatura aberta com compras; sem compra, nada a pagar; cartão inativo fica fora', () => {
    const list = widgetCards([card({}), card({ id: 'c6', name: 'C6' }), card({ id: 'old', isActive: false })], [buy], []);
    expect(list.map((c) => [c.id, c.usedPct, c.invoice?.amount ?? null, c.invoice?.closed ?? null])).toEqual([
      ['nu', 40, 400, false],
      ['c6', 0, null, null],
    ]);
  });
});
