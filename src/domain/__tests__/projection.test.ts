import { projectEndBalanceForSplitView } from '../projection';

describe('projectEndBalanceForSplitView', () => {
  it('desconta da visão "minha parte" só as fixas ainda não lançadas', () => {
    // SQL: receita 5000, despesas 3000 → saldo 2000; fixas pendentes 500 → projeção 1500
    const sql = { netBalance: 2000, projectedEndBalance: 1500 };
    // Na visão rateada, minhas despesas são 1800 → saldo 3200
    expect(projectEndBalanceForSplitView(sql, 3200)).toBe(2700);
  });

  it('sem fixas pendentes, a projeção é o próprio saldo da visão rateada', () => {
    expect(projectEndBalanceForSplitView({ netBalance: -100.1, projectedEndBalance: -100.1 }, 42.37)).toBe(42.37);
  });

  it('soma em centavos, sem erro de ponto flutuante', () => {
    expect(projectEndBalanceForSplitView({ netBalance: 0.3, projectedEndBalance: 0.1 }, 0.3)).toBe(0.1);
  });
});
