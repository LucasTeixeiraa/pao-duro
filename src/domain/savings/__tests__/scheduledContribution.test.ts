import { SavingsGoal, Transaction } from '../../../types';
import {
  contributionDueDate,
  getContributionStatus,
  isSalaryIncome,
  planContributionReminders,
  suggestContributionsAfterIncome,
} from '../scheduledContribution';

const goal = (over: Partial<SavingsGoal> = {}): SavingsGoal => ({
  id: 'goal-viagem',
  name: 'Viagem',
  targetAmount: 5000,
  currentAmount: 1000,
  color: '#123456',
  icon: 'airplane',
  isCompleted: false,
  createdAt: 0,
  autoAmount: 300,
  autoDay: 5,
  autoAccountId: 'acc-banco',
  ...over,
});

const tx = (over: Partial<Transaction> = {}): Transaction => ({
  id: `tx-${Math.random()}`,
  title: 'Aplicação em Caixinha',
  amount: 100,
  date: '2026-12-03',
  classification: 'transferencia_interna',
  categoryId: 'cat-transferencia',
  categoryName: 'Transferência',
  categoryIcon: 'swap',
  categoryColor: '#000000',
  transferType: 'bank_to_vault',
  savingsGoalId: 'goal-viagem',
  ...over,
} as Transaction);

describe('contributionDueDate', () => {
  it('usa o dia do mês e cai no último dia quando o mês é curto', () => {
    expect(contributionDueDate(5, '2026-12')).toBe('2026-12-05');
    expect(contributionDueDate(31, '2027-02')).toBe('2027-02-28');
    expect(contributionDueDate(30, '2028-02')).toBe('2028-02-29');
  });
});

describe('getContributionStatus', () => {
  it('soma só os aportes desta caixinha no mês e calcula o que falta em centavos', () => {
    const txs = [
      tx({ amount: 100.1, date: '2026-12-03' }),
      tx({ amount: 50.2, date: '2026-12-10T08:00' }),
      tx({ amount: 999, date: '2026-11-30' }), // outro mês
      tx({ amount: 999, savingsGoalId: 'goal-outra' }), // outra caixinha
      tx({ amount: 999, transferType: 'vault_to_bank' }), // resgate não conta
    ];
    const s = getContributionStatus(goal(), txs, '2026-12-15');
    expect(s).toEqual({
      planned: 300,
      contributed: 150.3,
      remaining: 149.7,
      dueDate: '2026-12-05',
      isDue: true,
    });
  });

  it('não está na hora antes do dia, nem quando o mês já foi cumprido', () => {
    expect(getContributionStatus(goal(), [], '2026-12-04')?.isDue).toBe(false);
    expect(getContributionStatus(goal(), [tx({ amount: 300 })], '2026-12-20')).toMatchObject({
      remaining: 0,
      isDue: false,
    });
  });

  it('caixinha sem aporte programado ou concluída não tem status', () => {
    expect(getContributionStatus(goal({ autoAmount: undefined }), [], '2026-12-15')).toBeNull();
    expect(getContributionStatus(goal({ autoAmount: 0 }), [], '2026-12-15')).toBeNull();
    expect(getContributionStatus(goal({ isCompleted: true }), [], '2026-12-15')).toBeNull();
  });

  it('caixinha sem meta (alvo zero) pede o valor programado inteiro', () => {
    expect(getContributionStatus(goal({ targetAmount: 0 }), [], '2026-12-15')?.remaining).toBe(300);
  });

  it('nunca pede mais do que falta para a meta', () => {
    const s = getContributionStatus(goal({ currentAmount: 4900 }), [], '2026-12-15');
    expect(s?.planned).toBe(100);
    expect(s?.remaining).toBe(100);
  });
});

describe('planContributionReminders', () => {
  it('agenda o aviso deste mês quando ainda não passou', () => {
    const r = planContributionReminders([goal()], [], new Date(2026, 11, 1, 12, 0));
    expect(r).toEqual([
      expect.objectContaining({
        kind: 'contribution',
        id: 'contribution:goal-viagem:2026-12-05',
        goalId: 'goal-viagem',
        title: 'Viagem',
        dueDate: '2026-12-05',
        fireDate: '2026-12-05',
      }),
    ]);
  });

  it('passou o dia ou já guardou: agenda o do mês seguinte', () => {
    const late = planContributionReminders([goal()], [], new Date(2026, 11, 15, 12, 0));
    expect(late[0].dueDate).toBe('2027-01-05');
    const done = planContributionReminders([goal()], [tx({ amount: 300 })], new Date(2026, 11, 1, 12, 0));
    expect(done[0].dueDate).toBe('2027-01-05');
  });

  it('ignora caixinhas sem programação ou concluídas', () => {
    expect(
      planContributionReminders([goal({ autoDay: undefined }), goal({ isCompleted: true })], [], new Date(2026, 11, 1))
    ).toEqual([]);
  });
});

describe('sugestão ao lançar o salário', () => {
  const salary = (over: Partial<Transaction> = {}) =>
    tx({
      classification: 'receita',
      categoryId: 'cat-salario',
      categoryName: 'Salário & Benefícios',
      transferType: undefined,
      savingsGoalId: undefined,
      amount: 5000,
      date: '2026-12-05',
      ...over,
    });

  it('reconhece receita de salário pelo id ou pelo nome da categoria', () => {
    expect(isSalaryIncome(salary())).toBe(true);
    expect(isSalaryIncome(salary({ categoryId: 'cat-x', categoryName: 'Salario' }))).toBe(true);
    expect(isSalaryIncome(salary({ categoryId: 'cat-reembolsos', categoryName: 'Reembolsos' }))).toBe(false);
    expect(isSalaryIncome(salary({ classification: 'despesa_variavel' as Transaction['classification'] }))).toBe(false);
  });

  it('sugere as caixinhas que ainda faltam no mês do salário, mesmo antes do dia', () => {
    const goals = [goal(), goal({ id: 'goal-feita', name: 'Feita' }), goal({ id: 'goal-sem', autoAmount: undefined })];
    const txs = [tx({ savingsGoalId: 'goal-feita', amount: 300, date: '2026-12-01' })];
    const out = suggestContributionsAfterIncome(salary({ date: '2026-12-02' }), goals, txs);
    expect(out.map((s) => [s.goal.id, s.remaining])).toEqual([['goal-viagem', 300]]);
  });

  it('não sugere nada para outras receitas', () => {
    expect(suggestContributionsAfterIncome(salary({ categoryId: 'cat-r', categoryName: 'Reembolsos' }), [goal()], [])).toEqual([]);
  });
});

describe('caixinha sem meta marcada como concluída (dado legado)', () => {
  it('continua com aporte: sem alvo não existe "concluída"', () => {
    const status = getContributionStatus(
      goal({ targetAmount: 0, currentAmount: 0, isCompleted: true, autoAmount: 150, autoDay: 17 }),
      [],
      '2026-12-16'
    );
    expect(status?.planned).toBe(150);
  });
});
