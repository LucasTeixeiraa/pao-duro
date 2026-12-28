/** Conta padrão da forma de pagamento: gravação, edição e uso no lançamento sem conta. */
import { bootstrapDatabase } from '../bootstrap';
import { BackupPayloadData, exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from '../backupRestore';
import { AccountRepository, PaymentMethodRepository, TransactionRepository } from '../repositories';
import { createBootstrappedDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

let db: TestDatabase;
const balance = (id: string) =>
  (db.raw.prepare('SELECT balance FROM accounts WHERE id = ?').get(id) as { balance: number }).balance;

const tx = (extra: Record<string, unknown> = {}) => ({
  title: 'Almoço',
  amount: 30,
  date: '2026-12-10T12:00',
  classification: 'despesa_variavel' as const,
  categoryId: 'cat-comida',
  categoryName: 'Comida',
  categoryIcon: 'restaurant',
  categoryColor: '#10B981',
  ...extra,
});

beforeEach(async () => {
  db = await createBootstrappedDatabase();
  await insertCategory(db, 'cat-comida', 'Comida');
  await PaymentMethodRepository.insert(db, {
    id: 'pm-vale', name: 'Vale Azul', icon: 'gift-outline', color: '#EC4899', isFavorite: false, accountId: 'acc-voucher',
  });
});

it('lançamento sem conta usa a conta da forma de pagamento e desconta o saldo dela', async () => {
  const saved = await TransactionRepository.insert(db, tx({ paymentMethodId: 'pm-vale', paymentMethodName: 'Vale Azul' }));
  expect(saved.accountId).toBe('acc-voucher');
  expect(balance('acc-voucher')).toBe(-30);
});

it('a conta da categoria continua valendo antes, como na v2.2.0', async () => {
  await db.runAsync("UPDATE categories SET account_id = 'acc-main' WHERE id = 'cat-comida'");
  const saved = await TransactionRepository.insert(db, tx({ paymentMethodId: 'pm-vale' }));
  expect(saved.accountId).toBe('acc-main');
});

it('compra no crédito não puxa conta da forma de pagamento', async () => {
  await PaymentMethodRepository.insert(db, {
    id: 'pm-cred', name: 'Cartão de Crédito', icon: 'card-outline', color: '#8B5CF6', isFavorite: false, accountId: 'acc-main',
  });
  const saved = await TransactionRepository.insert(db, tx({ paymentMethodId: 'pm-cred', paymentMethodName: 'Cartão de Crédito' }));
  expect(saved.accountId).toBeUndefined();
  expect(balance('acc-main')).toBe(0);
});

it('conta padrão inativa não é usada', async () => {
  await db.runAsync("UPDATE accounts SET is_active = 0 WHERE id = 'acc-voucher'");
  expect((await TransactionRepository.insert(db, tx({ paymentMethodId: 'pm-vale' }))).accountId).toBeUndefined();
});

it('editar a forma muda nome e conta; excluir a conta só desfaz o vínculo', async () => {
  const pm = (await PaymentMethodRepository.getAll(db)).find((p) => p.id === 'pm-vale')!;
  await PaymentMethodRepository.update(db, { ...pm, name: 'Vale Verde', accountId: 'acc-cash' });
  const edited = (await PaymentMethodRepository.getAll(db)).find((p) => p.id === 'pm-vale')!;
  expect([edited.name, edited.accountId]).toEqual(['Vale Verde', 'acc-cash']);
  await AccountRepository.delete(db, 'acc-cash');
  expect((await PaymentMethodRepository.getAll(db)).find((p) => p.id === 'pm-vale')!.accountId).toBeUndefined();
});

it('trocar a conta padrão não mexe em lançamentos antigos nem em saldos', async () => {
  const old = await TransactionRepository.insert(db, tx({ paymentMethodId: 'pm-vale' }));
  const pm = (await PaymentMethodRepository.getAll(db)).find((p) => p.id === 'pm-vale')!;
  await PaymentMethodRepository.update(db, { ...pm, accountId: 'acc-main' });
  expect((await TransactionRepository.getById(db, old.id))!.accountId).toBe('acc-voucher');
  expect([balance('acc-voucher'), balance('acc-main')]).toEqual([-30, 0]);
});

it('banco que ficou sem nenhuma forma ganha as padrão ao abrir o app', async () => {
  db.raw.exec('DELETE FROM payment_methods');
  await bootstrapDatabase(db);
  expect(await PaymentMethodRepository.getAll(db)).toHaveLength(5);
});

it('restaurar um backup antigo sem formas de pagamento traz as padrão; um com formas fica como está', async () => {
  const backup = JSON.parse(await exportDatabaseToBackupJSON(db)) as BackupPayloadData;
  const { paymentMethods: _gone, ...old } = backup;
  await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, old as BackupPayloadData));
  expect((await PaymentMethodRepository.getAll(db)).map((p) => p.name)).toEqual([
    'PIX', 'Cartão de Débito', 'Cartão de Crédito', 'Vale / Voucher', 'Dinheiro',
  ]);
  const only = { ...backup, paymentMethods: backup.paymentMethods?.filter((p) => p.id === 'pm-vale') };
  await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, only));
  expect((await PaymentMethodRepository.getAll(db)).map((p) => p.id)).toEqual(['pm-vale']);
});
