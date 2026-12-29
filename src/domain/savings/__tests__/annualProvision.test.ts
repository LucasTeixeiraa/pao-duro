import { FixedExpense, SavingsGoal, Transaction } from '../../../types';
import { getProvisionPlan, pickProvisionWithdrawal, resolveProvisionedGoals } from '../annualProvision';
import { planContributionReminders } from '../scheduledContribution';

const fixed = (over: Partial<FixedExpense> = {}): FixedExpense => ({
  id: 'fx-ipva',
  title: 'IPVA',
  amount: 1200,
  categoryId: 'cat-transporte',
  categoryName: 'Transporte',
  categoryIcon: 'car',
  categoryColor: '#123456',
  recurrence: 'anual',
  dueDay: 10,
  durationMode: 'indeterminada',
  startDate: '2026-02',
  active: true,
  createdAt: 0,
  ...over,
});

const goal = (over: Partial<SavingsGoal> = {}): SavingsGoal => ({
  id: 'goal-ipva',
  name: 'IPVA',
  targetAmount: 0,
  currentAmount: 0,
  color: '#123456',
  icon: 'cube',
  isCompleted: false,
  createdAt: 0,
  autoDay: 5,
  provisionFixedId: 'fx-ipva',
  ...over,
});

const deposit = (amount: number, date: string): Transaction =>
  ({
    id: `tx-${date}-${amount}`,
    title: 'Aplicação em Caixinha',
    amount,
    date,
    classification: 'transferencia_interna',
    categoryId: 'cat-transferencia',
    categoryName: 'Transferência',
    categoryIcon: 'swap',
    categoryColor: '#000000',
    transferType: 'bank_to_vault',
    savingsGoalId: 'goal-ipva',
  }) as Transaction;

const launched = (date: string): Transaction =>
  ({
    id: `tx-fixa-${date}`,
    title: 'IPVA',
    amount: 1200,
    date,
    classification: 'despesa_fixa',
    categoryId: 'cat-transporte',
    categoryName: 'Transporte',
    categoryIcon: 'car',
    categoryColor: '#123456',
    isFixed: true,
    fixedExpenseId: 'fx-ipva',
  }) as Transaction;

describe('getProvisionPlan', () => {
  it('ignorada neste ano, a caixinha passa a juntar para a do ano que vem', () => {
    const plan = getProvisionPlan(fixed({ skippedDates: ['2027-02-10'] }), goal(), [], '2026-12-15');
    expect(plan?.dueDate).toBe('2028-02-10');
  });

  it('divide o valor pelos meses até o vencimento, contando o mês atual', () => {
    const plan = getProvisionPlan(fixed(), goal(), [], '2026-12-16');
    expect(plan).toMatchObject({ dueDate: '2027-02-10', monthsLeft: 3, monthly: 400, missing: 1200, isCovered: false });
  });

  it('o que foi guardado no mês não muda a parcela do mês', () => {
    const plan = getProvisionPlan(fixed(), goal({ currentAmount: 400 }), [deposit(400, '2026-12-16')], '2026-12-20');
    expect(plan).toMatchObject({ monthly: 400, missing: 800 });
  });

  it('no mês seguinte divide o que falta pelos meses restantes', () => {
    const plan = getProvisionPlan(fixed(), goal({ currentAmount: 400 }), [deposit(400, '2026-12-16')], '2027-01-05');
    expect(plan).toMatchObject({ monthsLeft: 2, monthly: 400, missing: 800 });
  });

  it('no mês do vencimento pede tudo o que falta', () => {
    const plan = getProvisionPlan(fixed(), goal({ currentAmount: 800 }), [], '2027-02-03');
    expect(plan).toMatchObject({ dueDate: '2027-02-10', monthsLeft: 1, monthly: 400 });
  });

  it('caixinha cheia: nada a guardar e garantida', () => {
    const plan = getProvisionPlan(fixed(), goal({ currentAmount: 1500 }), [], '2026-12-16');
    expect(plan).toMatchObject({ monthly: 0, missing: 0, isCovered: true });
  });

  it('depois de lançada, mira o vencimento seguinte e arredonda para cima no centavo', () => {
    const plan = getProvisionPlan(fixed(), goal(), [launched('2027-02-10')], '2027-02-15');
    expect(plan).toMatchObject({ dueDate: '2028-02-10', monthsLeft: 13, monthly: 92.31 });
  });

  it('dia 31 em fevereiro vira o último dia do mês', () => {
    expect(getProvisionPlan(fixed({ dueDay: 31 }), goal(), [], '2026-12-16')?.dueDate).toBe('2027-02-28');
  });

  it('personalizada a cada 6 meses também é provisionada', () => {
    const fx = fixed({ recurrence: 'personalizada', customIntervalMonths: 6, startDate: '2026-09', dueDay: 5, amount: 1000 });
    expect(getProvisionPlan(fx, goal(), [], '2026-12-16')).toMatchObject({ dueDate: '2027-03-05', monthsLeft: 4, monthly: 250 });
  });

  it('mensal ou pausada não é provisionada', () => {
    expect(getProvisionPlan(fixed({ recurrence: 'mensal' }), goal(), [], '2026-12-16')).toBeNull();
    expect(getProvisionPlan(fixed({ active: false }), goal(), [], '2026-12-16')).toBeNull();
  });
});

describe('resolveProvisionedGoals', () => {
  it('troca o aporte da caixinha provisionada pela parcela calculada', () => {
    const [g, other] = resolveProvisionedGoals(
      [goal(), goal({ id: 'goal-viagem', provisionFixedId: undefined, autoAmount: 300 })],
      [fixed()],
      [],
      '2026-12-16'
    );
    expect(g.autoAmount).toBe(400);
    expect(other.autoAmount).toBe(300);
  });

  it('sem a fixa (apagada) a caixinha fica sem aporte', () => {
    const [g] = resolveProvisionedGoals([goal({ autoAmount: 999 })], [], [], '2026-12-16');
    expect(g.autoAmount).toBeUndefined();
  });

  it('a caixinha provisionada ganha o aviso do aporte', () => {
    const goals = resolveProvisionedGoals([goal()], [fixed()], [], '2026-12-02');
    const [reminder] = planContributionReminders(goals, [], new Date(2026, 11, 2, 8, 0));
    expect(reminder).toMatchObject({ goalId: 'goal-ipva', dueDate: '2026-12-05' });
  });
});

describe('pickProvisionWithdrawal', () => {
  it('sugere resgatar o valor lançado, limitado ao saldo da caixinha', () => {
    expect(pickProvisionWithdrawal('fx-ipva', 120000, [goal({ currentAmount: 1200 })])).toEqual({ goalId: 'goal-ipva', cents: 120000 });
    expect(pickProvisionWithdrawal('fx-ipva', 130050, [goal({ currentAmount: 800 })])).toEqual({ goalId: 'goal-ipva', cents: 80000 });
    expect(pickProvisionWithdrawal('fx-ipva', 50000, [goal({ currentAmount: 800 })])).toEqual({ goalId: 'goal-ipva', cents: 50000 });
  });

  it('sem caixinha vinculada ou sem saldo, não sugere nada', () => {
    expect(pickProvisionWithdrawal('fx-ipva', 120000, [goal({ currentAmount: 0 })])).toBeNull();
    expect(pickProvisionWithdrawal('fx-outra', 120000, [goal({ currentAmount: 800 })])).toBeNull();
  });
});
