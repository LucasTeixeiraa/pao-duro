import { Account, Category, CreditCard, FixedExpense, PaymentMethod, Transaction } from '../../../types';
import { getLaunchedFixedDates } from '../../../utils/recurrence';
import { buildFixedOccurrence, fixedLaunchDate } from '../fixedLaunch';
import {
  describeReminder,
  parseReminderDaysBefore,
  planFixedReminders,
  planInvoiceReminders,
} from '../planReminders';

const fixed = (over: Partial<FixedExpense> = {}): FixedExpense => ({
  id: 'fe-luz',
  title: 'Conta de luz',
  amount: 120.5,
  categoryId: 'cat-casa',
  categoryName: 'Casa',
  categoryIcon: 'home',
  categoryColor: '#123456',
  paymentMethodId: 'pm-pix',
  paymentMethodName: 'Pix',
  recurrence: 'mensal',
  dueDay: 10,
  durationMode: 'indeterminada',
  startDate: '2026-01',
  active: true,
  createdAt: 0,
  ...over,
});

const launchedTx = (fixedExpenseId: string, date: string): Transaction =>
  ({
    id: `tx-${date}`,
    title: 'x',
    amount: 1,
    date,
    classification: 'despesa_fixa',
    categoryId: 'cat-casa',
    categoryName: 'Casa',
    categoryIcon: 'home',
    categoryColor: '#123456',
    isFixed: true,
    fixedExpenseId,
    createdAt: 0,
  }) as Transaction;

// Hora local fixa: 14/12/2026 às 08:00
const at = (date: string, hour = 8, minute = 0) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute);
};

const plan = (fes: FixedExpense[], now: Date, daysBefore = 2, txs: Transaction[] = []) =>
  planFixedReminders({ fixedExpenses: fes, launched: getLaunchedFixedDates(txs), now, daysBefore });

describe('planFixedReminders', () => {
  it('agenda os próximos 2 vencimentos de uma fixa mensal, com id determinístico', () => {
    const out = plan([fixed()], at('2026-12-14'));
    expect(out.map((r) => r.id)).toEqual(['fixed:fe-luz:2027-01-10', 'fixed:fe-luz:2027-02-10']);
    expect(out[0]).toMatchObject({
      fixedExpenseId: 'fe-luz',
      title: 'Conta de luz',
      dueDate: '2027-01-10',
      fireDate: '2027-01-08',
      hour: 9,
      minute: 15,
    });
  });

  it('pula o vencimento que já foi lançado', () => {
    const out = plan([fixed({ dueDay: 20 })], at('2026-12-14'), 2, [launchedTx('fe-luz', '2026-12-13')]);
    expect(out.map((r) => r.dueDate)).toEqual(['2027-01-20', '2027-02-20']);
  });

  it('não agenda fixa pausada', () => {
    expect(plan([fixed({ active: false })], at('2026-12-14'))).toEqual([]);
  });

  it('respeita a frequência trimestral e a anual', () => {
    const tri = plan([fixed({ recurrence: 'personalizada', customIntervalMonths: 3, startDate: '2026-11' })], at('2026-12-14'));
    expect(tri.map((r) => r.dueDate)).toEqual(['2027-02-10', '2027-05-10']);
    const anual = plan([fixed({ recurrence: 'anual', startDate: '2026-03' })], at('2026-12-14'));
    expect(anual.map((r) => r.dueDate)).toEqual(['2027-03-10', '2028-03-10']);
  });

  it('dia 31 cai no último dia de fevereiro, e a antecedência atravessa o mês', () => {
    const out = plan([fixed({ dueDay: 31 })], at('2027-01-31', 10));
    // 31/01 já passou das 9h15 (e o aviso seria 29/01): começa em fevereiro
    expect(out[0]).toMatchObject({ dueDate: '2027-02-28', fireDate: '2027-02-26' });
    expect(out[1]).toMatchObject({ dueDate: '2027-03-31', fireDate: '2027-03-29' });
  });

  it('vira o ano na antecedência', () => {
    const out = plan([fixed({ dueDay: 1 })], at('2026-12-14'), 3);
    expect(out[0]).toMatchObject({ dueDate: '2027-01-01', fireDate: '2026-12-29' });
  });

  it('"No dia" (0) avisa no próprio vencimento', () => {
    const out = plan([fixed()], at('2026-12-14'), 0);
    expect(out[0]).toMatchObject({ dueDate: '2027-01-10', fireDate: '2027-01-10' });
  });

  it('se a antecedência já passou, avisa no dia do vencimento', () => {
    // Vence amanhã (15/12), aviso de 2 dias seria 13/12, que já passou
    const out = plan([fixed({ dueDay: 15 })], at('2026-12-14'));
    expect(out[0]).toMatchObject({ dueDate: '2026-12-15', fireDate: '2026-12-15' });
  });

  it('vencimento hoje: avisa se ainda não deu 9h15, e não avisa depois', () => {
    expect(plan([fixed({ dueDay: 14 })], at('2026-12-14', 8), 0)[0]).toMatchObject({
      dueDate: '2026-12-14',
      fireDate: '2026-12-14',
    });
    expect(plan([fixed({ dueDay: 14 })], at('2026-12-14', 10), 0)[0]?.dueDate).toBe('2027-01-14');
  });

  it('fixa com prazo para no último mês', () => {
    const out = plan(
      [fixed({ durationMode: 'meses', durationMonths: 13, startDate: '2026-01' })],
      at('2026-12-14')
    );
    expect(out.map((r) => r.dueDate)).toEqual(['2027-01-10']);
  });
});

const card = (over: Partial<CreditCard> = {}): CreditCard => ({
  id: 'card-1',
  name: 'Cartão Azul',
  limit: 5000,
  closingDay: 3,
  dueDay: 10,
  color: '#000000',
  icon: 'card',
  isActive: true,
  createdAt: 0,
  ...over,
});

const purchase = (date: string, amount: number, creditCardId = 'card-1'): Transaction =>
  ({
    id: `p-${date}-${amount}`,
    title: 'Compra',
    amount,
    date,
    classification: 'despesa_variavel',
    categoryId: 'c',
    categoryName: 'C',
    categoryIcon: 'i',
    categoryColor: '#000000',
    creditCardId,
    createdAt: 0,
  }) as Transaction;

describe('planInvoiceReminders', () => {
  it('avisa a fatura fechada com saldo e a aberta com compras, uma vez por fatura', () => {
    const out = planInvoiceReminders({
      cards: [card()],
      transactions: [purchase('2026-11-20', 100), purchase('2026-12-10', 50)],
      payments: [],
      now: at('2026-12-14'),
      daysBefore: 2,
    });
    // Fechada em 03/12 vence 10/12 (já passou); aberta fecha 03/01 e vence 10/01
    expect(out.map((r) => [r.dueDate, r.fireDate])).toEqual([['2027-01-10', '2027-01-08']]);
    expect(out[0]).toMatchObject({ cardId: 'card-1', title: 'Cartão Azul', hour: 9, minute: 0 });
    expect(out[0].id).toBe('invoice:inv-card-1-2027-01-03');
  });

  it('não avisa fatura zerada nem cartão inativo', () => {
    expect(
      planInvoiceReminders({ cards: [card()], transactions: [], payments: [], now: at('2026-12-14'), daysBefore: 2 })
    ).toEqual([]);
    expect(
      planInvoiceReminders({
        cards: [card({ isActive: false })],
        transactions: [purchase('2026-12-10', 50)],
        payments: [],
        now: at('2026-12-14'),
        daysBefore: 2,
      })
    ).toEqual([]);
  });
});

describe('fixedLaunchDate', () => {
  it('hoje, quando hoje ainda é do mês do vencimento', () => {
    expect(fixedLaunchDate(fixed(), '2026-12-10', '2026-12-08')).toBe('2026-12-08');
    expect(fixedLaunchDate(fixed(), '2026-12-10', '2026-12-20')).toBe('2026-12-20');
  });

  it('o vencimento, quando hoje cairia em outra ocorrência', () => {
    // Aviso em 29/12 de uma conta que vence 01/01: o lançamento tem de ser de janeiro
    expect(fixedLaunchDate(fixed({ dueDay: 1 }), '2027-01-01', '2026-12-29')).toBe('2027-01-01');
  });
});

const account = (id: string, over: Partial<Account> = {}): Account => ({
  id,
  name: id,
  type: 'checking',
  balance: 0,
  color: '#000000',
  icon: 'wallet',
  isFavorite: false,
  isActive: true,
  order: 0,
  createdAt: 0,
  ...over,
});

const pm = (over: Partial<PaymentMethod> = {}): PaymentMethod => ({
  id: 'pm-pix',
  name: 'Pix',
  icon: 'flash',
  color: '#000000',
  isFavorite: false,
  order: 0,
  ...over,
});

const category = (over: Partial<Category> = {}): Category =>
  ({ id: 'cat-casa', name: 'Casa', icon: 'home', color: '#654321', ...over }) as Category;

describe('buildFixedOccurrence', () => {
  const base = {
    amountCents: 12050,
    date: '2026-12-10T09:15',
    accounts: [account('acc-1'), account('acc-2')],
    cards: [card()],
  };

  it('grava como despesa fixa ligada à fixa, com categoria atual e valor em reais', () => {
    const tx = buildFixedOccurrence({
      ...base,
      fixedExpense: fixed(),
      category: category(),
      paymentMethod: pm(),
    });
    expect(tx).toMatchObject({
      title: 'Conta de luz',
      amount: 120.5,
      date: '2026-12-10T09:15',
      classification: 'despesa_fixa',
      isFixed: true,
      fixedExpenseId: 'fe-luz',
      categoryId: 'cat-casa',
      categoryColor: '#654321',
      paymentMethodId: 'pm-pix',
      accountId: 'acc-1',
    });
    expect(tx.creditCardId).toBeUndefined();
  });

  it('conta: categoria → forma de pagamento → primeira ativa', () => {
    const withCat = buildFixedOccurrence({
      ...base,
      fixedExpense: fixed(),
      category: category({ accountId: 'acc-2' }),
      paymentMethod: pm({ accountId: 'acc-1' }),
    });
    expect(withCat.accountId).toBe('acc-2');
    const withPm = buildFixedOccurrence({
      ...base,
      fixedExpense: fixed(),
      category: category(),
      paymentMethod: pm({ accountId: 'acc-2' }),
    });
    expect(withPm.accountId).toBe('acc-2');
  });

  it('forma de pagamento de crédito vai para a fatura, sem conta', () => {
    const tx = buildFixedOccurrence({
      ...base,
      fixedExpense: fixed({ paymentMethodName: 'Cartão de Crédito' }),
      category: category({ accountId: 'acc-2' }),
      paymentMethod: pm({ id: 'pm-cc', name: 'Cartão de Crédito' }),
    });
    expect(tx.creditCardId).toBe('card-1');
    expect(tx.accountId).toBeUndefined();
  });
});

describe('describeReminder', () => {
  const base = { id: 'x', dueDate: '2027-01-10', hour: 9, minute: 15 };

  it('conta fixa: hoje, amanhã ou a data, sempre sem valor', () => {
    const fixa = { ...base, kind: 'fixed' as const, fixedExpenseId: 'fe-luz', title: 'Conta de luz' };
    expect(describeReminder({ ...fixa, fireDate: '2027-01-10' })).toEqual({
      title: '📅 Conta de luz',
      body: 'Vence hoje. Toque para lançar.',
    });
    expect(describeReminder({ ...fixa, fireDate: '2027-01-09' }).body).toBe('Vence amanhã. Toque para lançar.');
    expect(describeReminder({ ...fixa, fireDate: '2027-01-07' }).body).toBe('Vence em 10/01. Toque para lançar.');
  });

  it('fatura: manda abrir o app para ver o valor', () => {
    const fatura = { ...base, kind: 'invoice' as const, cardId: 'card-1', title: 'Cartão Azul', fireDate: '2027-01-08' };
    expect(describeReminder(fatura)).toEqual({
      title: '💳 Fatura do Cartão Azul',
      body: 'Vence em 10/01. Abra o app para ver o valor.',
    });
  });
});

describe('parseReminderDaysBefore', () => {
  it('aceita "no dia" (0) e cai em 2 quando não há valor válido', () => {
    expect(parseReminderDaysBefore('0')).toBe(0);
    expect(parseReminderDaysBefore('3')).toBe(3);
    expect(parseReminderDaysBefore(null)).toBe(2);
    expect(parseReminderDaysBefore('abc')).toBe(2);
    expect(parseReminderDaysBefore('-1')).toBe(0);
    expect(parseReminderDaysBefore('30')).toBe(7);
  });
});
