import type { Account, SavingsGoal, Transaction } from '../../../types';
import type { HouseBudget } from '../../household';
import { buildWidgetSnapshot, MAX_WIDGET_ROWS, WIDGET_DAYS, WidgetInput } from '../widgetSnapshot';

const total: HouseBudget = { key: 'total', name: 'Total', icon: '', color: '', amount: 1000, updatedAt: 1 };
const shared = (date: string, amount: number) =>
  ({ date, amount, classification: 'despesa_variavel', isShared: true, paidBy: 'me', categoryName: 'Mercado' }) as Transaction;

const input = (over: Partial<WidgetInput> = {}): WidgetInput => ({
  today: '2026-12-28', privacy: false, remainingBudget: 400, withoutIncome: false, bills: [], house: null,
  accounts: [], vaults: [], cards: [], month: { monthKey: '2026-12', income: 0, expense: 0, budgets: [] }, ...over,
});
/** Um pouco de tudo, para conferir os blocos juntos */
const full = {
  accounts: [{ id: 'cc', name: 'Conta', type: 'checking', balance: 1250.4, isActive: true, order: 0 } as Account],
  vaults: [{ id: 'v', name: 'Viagem', targetAmount: 5000, currentAmount: 2500.9, isCompleted: false } as SavingsGoal],
  cards: [{ id: 'nu', name: 'Nu', color: '', usedPct: 43, invoice: { amount: 900.5, dueDate: '2027-01-02', closed: true } }],
  month: {
    monthKey: '2026-12', income: 4000, expense: 3000.6,
    budgets: [{ id: 'm', name: 'Mercado', color: '', spent: 460.7, limit: 500 }],
  },
};
/** O Intl usa espaço não separável depois do R$ */
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

describe('buildWidgetSnapshot', () => {
  it('leva os próximos dias prontos, para o widget mudar de dia sem abrir o app', () => {
    const { days } = buildWidgetSnapshot(input());
    expect(Object.keys(days)).toHaveLength(WIDGET_DAYS);
    expect(Object.keys(days)[0]).toBe('2026-12-28');
    // R$ 400 em 4 dias; no dia seguinte sobram 3
    expect(plain(days['2026-12-28'].today.value)).toBe('R$ 100,00');
    expect(plain(days['2026-12-29'].today.value)).toBe('R$ 133,33');
    expect(plain(days['2026-12-31'].today.value)).toBe('R$ 400,00');
    expect(days['2026-12-31'].today.caption).toBe('último dia do mês');
    // Mês novo: as receitas dele ainda não existem
    expect(days['2027-01-01'].today).toMatchObject({ value: '—', caption: 'Mês novo: abra o app' });
  });

  it('sem folga não mostra valor negativo', () => {
    const day = buildWidgetSnapshot(input({ remainingBudget: 0 })).days['2026-12-28'].today;
    expect(plain(day.value)).toBe('R$ 0,00');
    expect(day.caption).toBe('sem folga neste mês');
  });

  it('contas: prazo relativo ao dia mostrado, atrasada do mês primeiro e só 30 dias à frente', () => {
    const bills = [
      { id: 'luz', kind: 'fixed' as const, title: 'Luz', amount: 160, dueDate: '2026-12-27' },
      { id: 'nu', kind: 'invoice' as const, title: 'Fatura Nu', amount: 900.5, dueDate: '2026-12-29' },
      { id: 'aluguel', kind: 'fixed' as const, title: 'Aluguel', amount: 1800, dueDate: '2027-01-05' },
      { id: 'ipva', kind: 'fixed' as const, title: 'IPVA', amount: 700, dueDate: '2027-02-05' },
    ];
    const { days } = buildWidgetSnapshot(input({ bills }));
    expect(days['2026-12-28'].bills.items.map((b) => [b.title, plain(b.value), b.caption])).toEqual([
      ['Luz', 'R$ 160,00', 'Atrasada 1 d'],
      ['Fatura Nu', 'R$ 900,50', 'Vence amanhã'],
      ['Aluguel', 'R$ 1.800,00', 'Dia 05/01'],
    ]);
    expect(days['2026-12-29'].bills.items[1].caption).toBe('Vence hoje');
    // Virou o mês: a fixa atrasada do mês anterior sai, como no Início; a fatura fica
    expect(days['2027-01-02'].bills.items.map((b) => b.title)).toEqual(['Fatura Nu', 'Aluguel']);
    expect(days['2026-12-28'].bills.empty).toBeNull();
    expect(buildWidgetSnapshot(input()).days['2026-12-28'].bills.empty).toBe('Nada a pagar nos próximos 30 dias');
  });

  it('tocar numa conta fixa abre o lançar ou ignorar dela; numa fatura, a Carteira', () => {
    const bills = [
      { id: 'a', kind: 'fixed' as const, fixedExpenseId: 'fe 1', title: 'Luz', amount: 160, dueDate: '2026-12-29' },
      { id: 'b', kind: 'invoice' as const, title: 'Fatura Nu', amount: 900.5, dueDate: '2026-12-30' },
    ];
    const { items } = buildWidgetSnapshot(input({ bills })).days['2026-12-28'].bills;
    expect(items.map((i) => i.url)).toEqual(['dashboard?fixed=fe%201&due=2026-12-29', 'cards']);
  });

  it('manda mais contas do que um widget pequeno mostra: quem corta é a altura', () => {
    const bills = Array.from({ length: 14 }, (_, i) => ({
      id: `c${i}`, kind: 'fixed' as const, title: `Conta ${i}`, amount: 10, dueDate: '2026-12-30',
    }));
    const { items } = buildWidgetSnapshot(input({ bills })).days['2026-12-28'].bills;
    expect(items).toHaveLength(MAX_WIDGET_ROWS);
    expect(items[0].id).toBe('c0');
  });

  it('orçamento da casa: quanto resta e a barra; no mês novo recomeça cheio', () => {
    const { days } = buildWidgetSnapshot(
      input({ house: { budgets: [total], transactions: [shared('2026-12-10', 850)] } })
    );
    const { house } = days['2026-12-28'];
    expect([plain(house.value), plain(house.caption), house.progress]).toEqual([
      'Restam R$ 150,00', 'R$ 850,00 de R$ 1.000,00', 85,
    ]);
    expect(days['2027-01-01'].house.progress).toBe(0);
    const over = buildWidgetSnapshot(input({ house: { budgets: [total], transactions: [shared('2026-12-10', 1200)] } }));
    expect(plain(over.days['2026-12-28'].house.value)).toBe('Passou R$ 200,00');
    expect(over.days['2026-12-28'].house.progress).toBe(100);
  });

  it('sem casal ou sem orçamento, o widget da casa ensina onde criar', () => {
    expect(buildWidgetSnapshot(input()).days['2026-12-28'].house).toMatchObject({
      value: 'Sem orçamento', progress: null, url: 'settings?open=house',
    });
    expect(buildWidgetSnapshot(input({ house: { budgets: [], transactions: [] } })).days['2026-12-28'].house.url).toContain('goals');
  });

  it('quem não tem a renda vê quanto a casa pode gastar por dia', () => {
    const house = { budgets: [total], transactions: [shared('2026-12-10', 600)] };
    const day = buildWidgetSnapshot(input({ withoutIncome: true, remainingBudget: 0, house })).days['2026-12-28'].today;
    expect([day.title, plain(day.value)]).toEqual(['A casa pode gastar hoje', 'R$ 100,00']);
    const none = buildWidgetSnapshot(input({ withoutIncome: true, house: { budgets: [], transactions: [] } }));
    expect(none.days['2026-12-28'].today).toMatchObject({ value: '—', caption: 'Combinem um orçamento da casa' });
  });

  it('contas e caixinhas não dependem do dia; mês, faturas e tetos vão em cada dia', () => {
    const { always, days } = buildWidgetSnapshot(input(full));
    expect(plain(always.accounts.headline ?? '')).toBe('R$ 1.250,40');
    expect(always.vaults.items[0].progress).toBe(50);
    expect(plain(days['2026-12-28'].month.balance ?? '')).toBe('R$ 999,40');
    expect(days['2026-12-28'].budgets.items[0].value).toBe('92%');
    expect(days['2027-01-01'].month).toMatchObject({ balance: null, empty: 'Mês novo: abra o app' });
    expect(days['2027-01-01'].budgets.items[0].value).toBe('0%');
    expect(days['2027-01-01'].cards.items[0].caption).toContain('Vence amanhã');
  });

  it('com valores ocultos, nenhum número de dinheiro sai do app', () => {
    const snapshot = buildWidgetSnapshot(
      input({
        privacy: true,
        bills: [{ id: 'luz', kind: 'fixed', title: 'Luz', amount: 160.75, dueDate: '2026-12-29' }],
        house: { budgets: [total], transactions: [shared('2026-12-10', 850)] },
        ...full,
      })
    );
    const text = JSON.stringify(snapshot);
    expect(text).not.toMatch(/\d,\d\d/);
    // Porcentagem e barra contam quase o mesmo que o valor
    expect(text).not.toMatch(/\d+%/);
    expect(text).not.toMatch(/"progress":\d/);
    expect(text).toContain('••••');
    // O widget sabe que quem esconde é o app: o olho dele não teria o que mostrar
    expect(snapshot.privacy).toBe(true);
    // A barra também entrega quanto já foi
    expect(snapshot.days['2026-12-28'].house.progress).toBeNull();
  });
});
