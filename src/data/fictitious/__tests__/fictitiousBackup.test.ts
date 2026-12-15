/**
 * O backup fictício do emulador precisa continuar restaurável com o código atual:
 * se o formato do backup mudar, este teste avisa antes do teste no aparelho.
 */
import initialBackup from '../../initialUserBackup.json';
import { generateFictitiousBackup, LAZER_BUDGET_CENTS, LAZER_SPENT_CENTS } from '../generateFictitiousBackup';
import { replaceDatabaseDataFromBackup } from '../../../db/backupRestore';
import { createBootstrappedDatabase } from '../../../db/__tests__/support/sqliteSimulator';
import { toCents } from '../../../utils/currencyMath';

const UNTIL = '2026-12-15';
const gen = () => generateFictitiousBackup(initialBackup.categories, { until: UNTIL });

describe('backup fictício', () => {
  it('é determinístico', () => {
    expect(JSON.stringify(gen())).toBe(JSON.stringify(gen()));
  });

  it('tem volume parecido com o uso real e nenhum saldo negativo', () => {
    const b = gen();
    expect(b.transactions.length).toBeGreaterThan(2500);
    for (const acc of b.accounts ?? []) expect(acc.balance).toBeGreaterThanOrEqual(0);
  });

  it('deixa Compras & Lazer em 70% do teto no mês de referência', () => {
    const b = gen();
    const lazer = b.categories.find((c) => c.id === 'cat-compras-lazer');
    expect(toCents(lazer?.budgetLimit ?? 0)).toBe(LAZER_BUDGET_CENTS);
    const spent = b.transactions
      .filter((t) => t.categoryId === 'cat-compras-lazer' && t.date.startsWith('2026-12'))
      .reduce((s, t) => s + toCents(t.amount), 0);
    expect(spent).toBe(LAZER_SPENT_CENTS);
  });

  it('restaura no banco real com contagens e saldos iguais aos do arquivo', async () => {
    const b = gen();
    const db = await createBootstrappedDatabase();
    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, b));
    const count = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transactions');
    expect(count?.n).toBe(b.transactions.length);
    const acc = await db.getFirstAsync<{ balance: number }>(
      "SELECT balance FROM accounts WHERE id = 'acc-fict-corrente'"
    );
    expect(toCents(acc?.balance ?? 0)).toBe(toCents(b.accounts?.[0].balance ?? 0));
  });
});
