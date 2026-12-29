/** Contas fixas ignoradas (v25): repositório, backup, restaurar padrões e atualização do banco. */
import * as v25 from '../migrations/v25_fixed_expense_skips';
import { BackupPayloadData, exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from '../backupRestore';
import { bootstrapDatabase } from '../bootstrap';
import { FixedExpenseRepository } from '../repositories';
import { resetDatabaseToDefaults } from '../reset';
import type { FixedExpense } from '../../types';
import { createBootstrappedDatabase, createTestDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

let db: TestDatabase;
beforeEach(async () => {
  db = await createBootstrappedDatabase();
  insertCategory(db, 'cat-saude', 'Saúde');
  await FixedExpenseRepository.insert(db, fixa());
});
afterEach(() => db.raw.close());

const fixa = (over: Partial<FixedExpense> = {}): FixedExpense => ({
  id: 'fx', title: 'Psicóloga', amount: 200, categoryId: 'cat-saude', categoryName: 'Saúde', categoryIcon: 'x', categoryColor: '#111111',
  recurrence: 'semanal', dueDay: 1, durationMode: 'indeterminada', startDate: '2026-12', active: true, createdAt: 1, ...over,
});
const rows = () => (db.raw.prepare('SELECT count(*) AS n FROM fixed_expense_skips').get() as { n: number }).n;
const skipped = async () => (await FixedExpenseRepository.getAll(db)).find((f) => f.id === 'fx')?.skippedDates;

describe('FixedExpenseRepository', () => {
  it('ignora, repete sem duplicar e desfaz', async () => {
    expect(await skipped()).toBeUndefined();
    await FixedExpenseRepository.skip(db, 'fx', ['2026-12-15', '2026-12-08']);
    await FixedExpenseRepository.skip(db, 'fx', ['2026-12-08']);
    expect(await skipped()).toEqual(['2026-12-08', '2026-12-15']);
    await FixedExpenseRepository.unskip(db, 'fx', ['2026-12-08']);
    expect(await skipped()).toEqual(['2026-12-15']);
  });

  it('excluir a fixa leva as ignoradas junto; as de outra fixa ficam', async () => {
    await FixedExpenseRepository.insert(db, fixa({ id: 'outra' }));
    await FixedExpenseRepository.skip(db, 'fx', ['2026-12-08']);
    await FixedExpenseRepository.skip(db, 'outra', ['2026-12-08']);
    await FixedExpenseRepository.delete(db, 'fx');
    expect(rows()).toBe(1);
  });

  it('editar valor ou dia mantém; mudar de quanto em quanto tempo repete limpa', async () => {
    await FixedExpenseRepository.skip(db, 'fx', ['2026-12-08']);
    await FixedExpenseRepository.update(db, fixa({ amount: 250, dueDay: 3 }));
    expect(await skipped()).toEqual(['2026-12-08']);
    // Senão uma semana ignorada viraria o mês inteiro ignorado
    await FixedExpenseRepository.update(db, fixa({ recurrence: 'mensal' }));
    expect(await skipped()).toBeUndefined();
  });
});

describe('backup', () => {
  it('vai e volta; backup antigo, sem o campo, funciona; data inválida é ignorada', async () => {
    await FixedExpenseRepository.skip(db, 'fx', ['2026-12-08']);
    const data = JSON.parse(await exportDatabaseToBackupJSON(db)) as BackupPayloadData;
    const target = await createBootstrappedDatabase();
    const read = async () => (await FixedExpenseRepository.getAll(target)).find((f) => f.id === 'fx')?.skippedDates;
    await target.withTransactionAsync(() => replaceDatabaseDataFromBackup(target, data));
    expect(await read()).toEqual(['2026-12-08']);

    data.fixedExpenses![0].skippedDates = ['ontem', '2026-12-15'] as string[];
    await target.withTransactionAsync(() => replaceDatabaseDataFromBackup(target, data));
    expect(await read()).toEqual(['2026-12-15']);

    delete data.fixedExpenses![0].skippedDates;
    await target.withTransactionAsync(() => replaceDatabaseDataFromBackup(target, data));
    expect(await read()).toBeUndefined();
    target.raw.close();
  });

  it('restaurar padrões limpa as ignoradas', async () => {
    await FixedExpenseRepository.skip(db, 'fx', ['2026-12-08']);
    await resetDatabaseToDefaults(db);
    expect(rows()).toBe(0);
  });
});

it('v25: a migration sozinha cria a tabela e pode rodar de novo', async () => {
  const old = createTestDatabase();
  await bootstrapDatabase(old);
  old.raw.exec('DROP TABLE fixed_expense_skips');
  await v25.up(old);
  await v25.up(old);
  expect(old.raw.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'fixed_expense_skips'").get()).toEqual({ n: 1 });
  old.raw.close();
});
