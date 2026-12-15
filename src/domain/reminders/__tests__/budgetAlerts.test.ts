/**
 * Alerta de teto do orçamento (PR #8): avisa a 80% e a 100% do teto de uma
 * categoria, no máximo uma vez por mês e por nível.
 */
import { Category, Transaction } from '../../../types';
import {
  BUDGET_ALERT_LEVELS,
  budgetAlertText,
  parseSentBudgetAlerts,
  planBudgetAlerts,
  serializeSentBudgetAlerts,
} from '../budgetAlerts';

const NOW = new Date(2026, 11, 15, 22, 30); // 15/12/2026, 22h30 (depois das 21h: o mês civil é o local)

const category = (id: string, name: string, budgetLimit?: number): Category =>
  ({ id, name, budgetLimit, classification: 'despesa_variavel', isActive: true }) as unknown as Category;

let seq = 0;
const tx = (categoryId: string, amount: number, date = '2026-12-10T12:00', classification = 'despesa_variavel'): Transaction =>
  ({ id: `t${++seq}`, categoryId, amount, date, classification }) as unknown as Transaction;

const plan = (transactions: Transaction[], categories: Category[], sent = new Set<string>()) =>
  planBudgetAlerts({ categories, transactions, now: NOW, sent });

describe('planBudgetAlerts', () => {
  const food = category('cat-alim', 'Alimentação', 500);

  it('abaixo de 80% não avisa', () => {
    expect(plan([tx('cat-alim', 399.99)], [food])).toEqual([]);
  });

  it('a partir de 80% avisa uma vez, em centavos (sem erro de ponto flutuante)', () => {
    // 0,1 + 0,2 + 399,7 = 400,00 exatos em centavos
    const alerts = plan([tx('cat-alim', 0.1), tx('cat-alim', 0.2), tx('cat-alim', 399.7)], [food]);
    expect(alerts).toEqual([{ categoryId: 'cat-alim', categoryName: 'Alimentação', level: 80, monthKey: '2026-12' }]);
  });

  it('a partir de 100% avisa o nível 100, sem repetir o de 80', () => {
    const alerts = plan([tx('cat-alim', 500)], [food]);
    expect(alerts.map((a) => a.level)).toEqual([100]);
  });

  it('nível já enviado no mês não repete', () => {
    expect(plan([tx('cat-alim', 450)], [food], new Set(['cat-alim:80']))).toEqual([]);
    expect(plan([tx('cat-alim', 520)], [food], new Set(['cat-alim:80'])).map((a) => a.level)).toEqual([100]);
    expect(plan([tx('cat-alim', 520)], [food], new Set(['cat-alim:80', 'cat-alim:100']))).toEqual([]);
  });

  it('só conta gastos do mês local corrente, da própria categoria', () => {
    const alerts = plan(
      [
        tx('cat-alim', 450, '2026-11-30T23:59'), // mês anterior
        tx('cat-alim', 450, '2027-01-01T00:00'), // mês seguinte
        tx('cat-outra', 450),
        tx('cat-alim', 100),
      ],
      [food]
    );
    expect(alerts).toEqual([]);
  });

  it('receita, transferência e ajuste de saldo não contam como gasto; despesa fixa conta', () => {
    const alerts = plan(
      [
        tx('cat-alim', 450, '2026-12-02T12:00', 'receita'),
        tx('cat-alim', 450, '2026-12-02T12:00', 'transferencia_interna'),
        tx('cat-alim', 450, '2026-12-02T12:00', 'ajuste_saldo'),
        tx('cat-alim', 400, '2026-12-02T12:00', 'despesa_fixa'),
      ],
      [food]
    );
    expect(alerts.map((a) => a.level)).toEqual([80]);
  });

  it('categoria sem teto (ou teto zero) nunca avisa', () => {
    expect(plan([tx('a', 1000), tx('b', 1000)], [category('a', 'A'), category('b', 'B', 0)])).toEqual([]);
  });

  it('várias categorias saem na ordem da lista', () => {
    const alerts = plan(
      [tx('cat-alim', 500), tx('cat-lazer', 90)],
      [food, category('cat-lazer', 'Lazer', 100)]
    );
    expect(alerts.map((a) => `${a.categoryId}:${a.level}`)).toEqual(['cat-alim:100', 'cat-lazer:80']);
  });
});

describe('registro dos alertas enviados', () => {
  it('ida e volta no mesmo mês; o nível 100 marca também o 80', () => {
    const raw = serializeSentBudgetAlerts('2026-12', new Set(), [
      { categoryId: 'cat-alim', categoryName: 'Alimentação', level: 100, monthKey: '2026-12' },
    ]);
    expect([...parseSentBudgetAlerts(raw, '2026-12')].sort()).toEqual(['cat-alim:100', 'cat-alim:80']);
  });

  it('virou o mês, o registro recomeça vazio', () => {
    const raw = serializeSentBudgetAlerts('2026-11', new Set(['x:80']), []);
    expect(parseSentBudgetAlerts(raw, '2026-12').size).toBe(0);
  });

  it('registro ausente ou corrompido vira vazio', () => {
    expect(parseSentBudgetAlerts(null, '2026-12').size).toBe(0);
    expect(parseSentBudgetAlerts('{quebrado', '2026-12').size).toBe(0);
    expect(parseSentBudgetAlerts('{"month":"2026-12","keys":"nao-lista"}', '2026-12').size).toBe(0);
  });
});

describe('texto do aviso', () => {
  it('mostra só a categoria e o nível, nunca valores (Modo Privacidade na tela de bloqueio)', () => {
    expect(BUDGET_ALERT_LEVELS).toEqual([80, 100]);
    const at80 = budgetAlertText({ categoryId: 'a', categoryName: 'Alimentação', level: 80, monthKey: '2026-12' });
    const at100 = budgetAlertText({ categoryId: 'a', categoryName: 'Alimentação', level: 100, monthKey: '2026-12' });
    expect(at80.title).toBe('Alimentação chegou a 80% do teto');
    expect(at100.title).toBe('Alimentação chegou ao teto do mês');
    for (const t of [at80, at100]) expect(`${t.title} ${t.body}`).not.toMatch(/R\$|\d+,\d{2}/);
  });
});
