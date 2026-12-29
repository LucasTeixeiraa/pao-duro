/** Aviso de backup em arquivo: o que conta como mudança desde o último arquivo. */
import { BackupPayloadData, exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from '../backupRestore';
import { loadBackupReminderInput, markFileBackup } from '../fileBackupMark';
import { AppSettingsRepository, FixedExpenseRepository, SETTING_KEYS, TransactionRepository } from '../repositories';
import { createBootstrappedDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

let db: TestDatabase;
beforeEach(async () => {
  db = await createBootstrappedDatabase();
  insertCategory(db, 'cat-saude', 'Saúde');
});
afterEach(() => db.raw.close());

const dayAt = (day: number) => new Date(2026, 11, day, 22, 30);
const launch = (id: string) =>
  TransactionRepository.insert(db, {
    id, title: 'Farmácia', amount: 30, type: 'expense', classification: 'despesa_variavel', categoryId: 'cat-saude',
    categoryName: 'Saúde', categoryIcon: 'x', categoryColor: '#111111', paymentMethodName: 'PIX', date: '2026-12-20T10:00',
    createdAt: dayAt(20).getTime(),
  } as Parameters<typeof TransactionRepository.insert>[1]);
const read = (day = 29) => loadBackupReminderInput(db, dayAt(day));
const changed = async () => (await read()).hasChanges;

describe('aviso de backup em arquivo', () => {
  it('sem arquivo: conta desde o primeiro lançamento; vazio não conta', async () => {
    expect(await read()).toMatchObject({ frequency: 'daily', since: null, hasFile: false });
    await launch('a');
    expect(await read()).toMatchObject({ since: '2026-12-20', hasFile: false, hasChanges: true, today: '2026-12-29' });
  });

  it('depois do arquivo, só uma mudança volta a contar: lançar, editar, apagar, ignorar uma fixa', async () => {
    await launch('a');
    await markFileBackup(db, dayAt(28));
    expect(await read()).toMatchObject({ since: '2026-12-28', hasFile: true, hasChanges: false });

    await launch('b');
    expect(await changed()).toBe(true);
    await markFileBackup(db, dayAt(28));
    db.raw.prepare("UPDATE transactions SET title = 'Outro nome' WHERE id = 'b'").run();
    expect(await changed()).toBe(true);
    await markFileBackup(db, dayAt(28));
    await TransactionRepository.delete(db, 'a');
    expect(await changed()).toBe(true);
    await markFileBackup(db, dayAt(28));
    await FixedExpenseRepository.skip(db, 'fx', ['2026-12-08']);
    expect(await changed()).toBe(true);
    await markFileBackup(db, dayAt(28));
    db.raw.prepare("UPDATE accounts SET name = 'Banco novo'").run();
    expect(await changed()).toBe(true);
  });

  it('mexer só nas preferências não pede um arquivo novo', async () => {
    await launch('a');
    await markFileBackup(db, dayAt(28));
    await AppSettingsRepository.set(db, SETTING_KEYS.backupReminderFrequency, 'weekly');
    expect(await read()).toMatchObject({ frequency: 'weekly', hasChanges: false });
    await AppSettingsRepository.set(db, SETTING_KEYS.backupReminderFrequency, 'qualquer coisa');
    expect((await read()).frequency).toBe('daily');
  });

  it('a marca e a frequência são deste aparelho: não vão no backup nem são trocadas por ele', async () => {
    await launch('a');
    await markFileBackup(db, dayAt(28));
    await AppSettingsRepository.set(db, SETTING_KEYS.backupReminderFrequency, 'weekly');
    const json = await exportDatabaseToBackupJSON(db);
    expect(json).not.toContain('file_backup_mark');
    expect(json).not.toContain('backup_reminder');
    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, JSON.parse(json) as BackupPayloadData));
    expect(await read()).toMatchObject({ frequency: 'weekly', since: '2026-12-28' });
  });

  it('marca ilegível vale como nenhuma', async () => {
    await launch('a');
    await AppSettingsRepository.set(db, SETTING_KEYS.fileBackupMark, '{quebrado');
    expect(await read()).toMatchObject({ since: '2026-12-20', hasFile: false, hasChanges: true });
  });
});
