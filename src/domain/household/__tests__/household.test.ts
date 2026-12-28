import { computeHouseBudget, HouseBudget, houseCategoryKey, HOUSE_TOTAL_KEY } from '../houseBudget';
import { houseWeightPct, resolveHouseFunding, resolveSyncedHouseAccount } from '../funding';
import { Household } from '../types';

const single = (earner: 'me' | 'partner', accountId: string | null = null): Household => ({
  mode: 'single_income', earner, accountId, updatedAt: 1,
});
const split: Household = { mode: 'split', earner: 'me', accountId: null, updatedAt: 0 };

describe('de onde saiu o dinheiro', () => {
  it('sem renda única, o gasto em comum é dividido', () => {
    expect(resolveHouseFunding({ household: split, paidBy: 'me', requested: 'house', hasOwnMoney: false })).toBeNull();
  });

  it('quem tem a renda sempre paga com o dinheiro da casa', () => {
    expect(resolveHouseFunding({ household: single('me'), paidBy: 'me', requested: 'received', hasOwnMoney: true })).toBe('house');
    expect(resolveHouseFunding({ household: single('partner'), paidBy: 'partner', hasOwnMoney: true })).toBe('house');
  });

  it('quem não tem renda escolhe; sem escolha, conta ou cartão próprios indicam dinheiro já recebido', () => {
    const base = { household: single('partner'), paidBy: 'me' as const };
    expect(resolveHouseFunding({ ...base, requested: 'received', hasOwnMoney: false })).toBe('received');
    expect(resolveHouseFunding({ ...base, requested: 'house', hasOwnMoney: true })).toBe('house');
    expect(resolveHouseFunding({ ...base, hasOwnMoney: false })).toBe('house');
    expect(resolveHouseFunding({ ...base, hasOwnMoney: true })).toBe('received');
  });

  it('o que já existia não muda de regra quando o casal troca de modo', () => {
    expect(resolveHouseFunding({ household: single('me'), paidBy: 'me', previous: null, requested: 'house', hasOwnMoney: true })).toBeNull();
    expect(resolveHouseFunding({ household: split, paidBy: 'me', previous: 'received', hasOwnMoney: true })).toBe('received');
    expect(resolveHouseFunding({ household: split, paidBy: 'me', previous: 'received', requested: 'house', hasOwnMoney: true })).toBe('house');
  });

  it('o gasto da casa conta inteiro nos dois; o dinheiro já recebido só para quem gastou', () => {
    expect([houseWeightPct('house', 'me'), houseWeightPct('house', 'partner')]).toEqual([100, 100]);
    expect([houseWeightPct('received', 'me'), houseWeightPct('received', 'partner')]).toEqual([100, 0]);
  });
});

describe('conta que o gasto sincronizado movimenta', () => {
  const at = (extra: Partial<Parameters<typeof resolveSyncedHouseAccount>[0]>) =>
    resolveSyncedHouseAccount({ household: single('me', 'acc-casa'), paidBy: 'partner', funding: 'house', changed: true, ...extra });

  it('só debita a conta da casa no aparelho de quem tem a renda', () => {
    expect(at({})).toBe('acc-casa');
    expect(at({ funding: 'received' })).toBeNull();
    expect(at({ household: single('partner', 'acc-casa') })).toBeNull();
    expect(at({ household: single('me') })).toBeNull();
  });

  it('edição comum não troca a conta já gravada', () => {
    expect(at({ changed: false, current: 'acc-antiga' })).toBe('acc-antiga');
    expect(at({ changed: false, current: null })).toBeNull();
  });

  it('meu gasto que passou para a conta da casa sai da minha conta', () => {
    const mine = { household: single('partner'), paidBy: 'me' as const, current: 'acc-minha' };
    expect(at({ ...mine, funding: 'house' })).toBeNull();
    expect(at({ ...mine, funding: 'received' })).toBe('acc-minha');
    expect(at({ ...mine, funding: 'house', changed: false })).toBe('acc-minha');
  });
});

describe('orçamento da casa', () => {
  const budget = (key: string, name: string, amount: number): HouseBudget => ({
    key, name, amount, icon: 'home', color: '#10B981', updatedAt: 1,
  });
  const tx = (amount: number, categoryName: string, extra = {}) => ({
    amount, categoryName, date: '2026-12-10T12:00', classification: 'despesa_variavel' as const,
    isShared: true, paidBy: 'me' as const, ...extra,
  });
  const budgets = [
    budget(HOUSE_TOTAL_KEY, 'Total da casa', 1000),
    budget(houseCategoryKey('Mercado'), 'Mercado', 400),
    budget(houseCategoryKey('Saúde'), 'Saúde', 100),
  ];
  const run = (transactions: ReturnType<typeof tx>[], today = '2026-12-22', list = budgets) =>
    computeHouseBudget({ budgets: list, transactions, monthKey: '2026-12', today });

  it('soma os gastos em comum dos dois, cheios, e ignora o que é só meu', () => {
    const r = run([
      tx(100.1, 'Mercado'),
      tx(200.2, 'mercádo', { paidBy: 'partner' }),
      tx(90, 'Saúde'),
      tx(50, 'Mercado', { isShared: false }),
      tx(70, 'Mercado', { date: '2026-11-30' }),
      tx(30, 'Mercado', { classification: 'receita' }),
    ]);
    expect(r).toMatchObject({ spent: 390.3, paidByMe: 190.1, paidByPartner: 200.2 });
    expect(r.total).toMatchObject({ spent: 390.3, remaining: 609.7, usedPct: 39 });
    expect(r.categories.map((c) => [c.name, c.spent, c.remaining, c.usedPct])).toEqual([
      ['Saúde', 90, 10, 90],
      ['Mercado', 300.3, 99.7, 75],
    ]);
  });

  it('divide o que resta pelos dias que faltam, contando hoje, sem passar do teto', () => {
    expect(run([tx(900, 'Mercado')])).toMatchObject({ daysLeft: 10, perDay: 10 });
    expect(run([tx(999.95, 'Mercado')]).perDay).toBe(0);
    expect(run([tx(1200, 'Mercado')])).toMatchObject({ perDay: 0, total: { remaining: -200, usedPct: 120 } });
  });

  it('fora do mês corrente ou sem teto geral não há valor por dia', () => {
    expect(run([], '2027-01-02')).toMatchObject({ perDay: null, daysLeft: null });
    expect(run([], '2026-12-22', budgets.slice(1))).toMatchObject({ total: null, perDay: null, daysLeft: 10 });
  });
});
