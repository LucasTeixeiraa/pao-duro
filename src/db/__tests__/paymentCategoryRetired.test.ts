/**
 * Passo 3: `credit_cards.payment_category_id` foi aposentado (a fatura usa `cat-fatura`).
 * A coluna continua no schema (SQLite não remove coluna com REFERENCES sem reconstruir a
 * tabela), mas o app não lê nem grava mais o campo. Backups antigos que o trazem
 * continuam restaurando.
 */
import { exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from '../backupRestore';
import { createBootstrappedDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

let db: TestDatabase;

beforeEach(async () => {
  db = await createBootstrappedDatabase();
  await insertCategory(db, 'cat-mercado', 'Mercado');
});

describe('payment_category_id aposentado', () => {
  it('restaura backup antigo com paymentCategoryId sem gravar o campo', async () => {
    const data = JSON.parse(await exportDatabaseToBackupJSON(db));
    data.creditCards = [
      {
        id: 'cc-1',
        name: 'Cartão',
        lastDigits: '1234',
        limit: 1000,
        closingDay: 5,
        dueDay: 12,
        color: '#8B5CF6',
        icon: 'card-outline',
        paymentCategoryId: 'cat-mercado',
        isActive: true,
        createdAt: Date.now(),
      },
    ];

    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, data));

    const row = await db.getFirstAsync<{ payment_category_id: string | null }>(
      "SELECT payment_category_id FROM credit_cards WHERE id = 'cc-1'"
    );
    expect(row).not.toBeNull();
    expect(row!.payment_category_id).toBeNull();
  });

  it('não exporta paymentCategoryId', async () => {
    await db.runAsync(
      `INSERT INTO credit_cards (id, name, credit_limit, closing_day, due_day, color, created_at, payment_category_id)
       VALUES ('cc-1', 'Cartão', 1000, 5, 12, '#8B5CF6', ?, 'cat-mercado')`,
      [Date.now()]
    );
    const data = JSON.parse(await exportDatabaseToBackupJSON(db));
    expect(data.creditCards).toHaveLength(1);
    expect(data.creditCards[0]).not.toHaveProperty('paymentCategoryId');
  });
});
