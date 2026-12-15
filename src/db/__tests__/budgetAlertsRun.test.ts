/**
 * Disparo do alerta de teto (PR #8) com o banco real: lê o registro do mês em
 * `app_settings`, dispara o que falta e grava só o que de fato saiu.
 */
import { Category, Transaction } from '../../types';
import { BudgetAlert } from '../../domain/reminders/budgetAlerts';
import { runBudgetAlerts } from '../../domain/reminders/runBudgetAlerts';
import { AppSettingsRepository, SETTING_KEYS } from '../repositories/AppSettingsRepository';
import { createBootstrappedDatabase } from './support/sqliteSimulator';

const DEZ = new Date(2026, 11, 15, 22, 30);
const JAN = new Date(2027, 0, 3, 9, 0);

const food = { id: 'cat-alim', name: 'Alimentação', budgetLimit: 500, isActive: true } as unknown as Category;
const tx = (amount: number, date = '2026-12-10T12:00'): Transaction =>
  ({ id: `t-${amount}-${date}`, categoryId: 'cat-alim', amount, date, classification: 'despesa_variavel' }) as unknown as Transaction;

function firer(result = true) {
  const fired: BudgetAlert[] = [];
  const fire = async (a: BudgetAlert) => {
    fired.push(a);
    return result;
  };
  return { fired, fire };
}

describe('runBudgetAlerts', () => {
  it('dispara uma vez a 80% e não repete na próxima rodada', async () => {
    const db = await createBootstrappedDatabase();
    const a = firer();
    await runBudgetAlerts(db, { categories: [food], transactions: [tx(400)], now: DEZ, fire: a.fire });
    await runBudgetAlerts(db, { categories: [food], transactions: [tx(400)], now: DEZ, fire: a.fire });
    expect(a.fired.map((x) => x.level)).toEqual([80]);
  });

  it('depois do 80, ao passar do teto dispara o 100', async () => {
    const db = await createBootstrappedDatabase();
    const a = firer();
    await runBudgetAlerts(db, { categories: [food], transactions: [tx(400)], now: DEZ, fire: a.fire });
    await runBudgetAlerts(db, { categories: [food], transactions: [tx(400), tx(150)], now: DEZ, fire: a.fire });
    expect(a.fired.map((x) => x.level)).toEqual([80, 100]);
  });

  it('sem permissão nada é gravado, e o aviso sai quando a permissão chegar', async () => {
    const db = await createBootstrappedDatabase();
    const negado = firer(false);
    await runBudgetAlerts(db, { categories: [food], transactions: [tx(500)], now: DEZ, fire: negado.fire });
    expect(await AppSettingsRepository.get(db, SETTING_KEYS.budgetAlertsSent)).toBeNull();

    const ok = firer();
    await runBudgetAlerts(db, { categories: [food], transactions: [tx(500)], now: DEZ, fire: ok.fire });
    expect(ok.fired.map((x) => x.level)).toEqual([100]);
  });

  it('no mês seguinte o registro recomeça e os gastos novos voltam a avisar', async () => {
    const db = await createBootstrappedDatabase();
    const a = firer();
    await runBudgetAlerts(db, { categories: [food], transactions: [tx(500)], now: DEZ, fire: a.fire });
    await runBudgetAlerts(db, {
      categories: [food],
      transactions: [tx(500), tx(420, '2027-01-02T12:00')],
      now: JAN,
      fire: a.fire,
    });
    expect(a.fired.map((x) => `${x.monthKey}:${x.level}`)).toEqual(['2026-12:100', '2027-01:80']);
  });

  it('um erro ao disparar não impede gravar os que já saíram', async () => {
    const db = await createBootstrappedDatabase();
    const casa = { id: 'cat-casa', name: 'Casa', budgetLimit: 100, isActive: true } as unknown as Category;
    const txs = [tx(500), { ...tx(100), id: 'c1', categoryId: 'cat-casa' } as Transaction];
    const fire = async (al: BudgetAlert) => {
      if (al.categoryId === 'cat-casa') throw new Error('falhou');
      return true;
    };
    await expect(runBudgetAlerts(db, { categories: [food, casa], transactions: txs, now: DEZ, fire })).rejects.toThrow(
      'falhou'
    );
    const raw = await AppSettingsRepository.get(db, SETTING_KEYS.budgetAlertsSent);
    expect(JSON.parse(raw ?? '{}').keys).toEqual(expect.arrayContaining(['cat-alim:80', 'cat-alim:100']));
    expect(JSON.parse(raw ?? '{}').keys).not.toContain('cat-casa:100');
  });
});
