/**
 * Importação de extrato (OFX/CSV): o lote é atômico. Uma falha no meio desfaz tudo:
 * nenhum lançamento, nenhuma regra aprendida e saldos intactos. O ícone e a cor vêm da
 * categoria realmente aplicada (regra ou sugestão), não da escolhida como padrão.
 */
import { CategoryRulesRepository } from '../repositories/CategoryRulesRepository';
import { StatementImportRepository } from '../repositories/StatementImportRepository';
import { TransactionRepository } from '../repositories/TransactionRepository';
import { ParsedBankTransaction, parseOFX } from '../../utils/bankStatementParser';
import { createBootstrappedDatabase, TestDatabase } from './support/sqliteSimulator';

let db: TestDatabase;

const item = (n: number, title: string, amount = 10 * n): ParsedBankTransaction => ({
  id: `p-${n}`,
  importHash: `hash-${n}`,
  title,
  amount,
  date: `2026-11-0${n}`,
  classification: 'despesa_variavel',
});

const defaults = {
  categoryId: 'cat-padrao',
  categoryName: 'Padrão',
  categoryIcon: 'icone-padrao',
  categoryColor: '#111111',
};

const countImported = async () =>
  (await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM transactions WHERE import_hash IS NOT NULL'
  ))!.n;

const sumBalances = async () =>
  (await db.getFirstAsync<{ s: number }>('SELECT COALESCE(SUM(balance), 0) AS s FROM accounts'))!.s;

beforeEach(async () => {
  db = await createBootstrappedDatabase();
  CategoryRulesRepository.invalidateCache();
  await db.runAsync(
    `INSERT INTO categories (id, name, classification, icon, color, display_order)
     VALUES ('cat-padrao', 'Padrão', 'despesa_variavel', 'icone-padrao', '#111111', 1),
            ('cat-mercado', 'Mercado', 'despesa_variavel', 'cart', '#22AA22', 2)`
  );
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('StatementImportRepository.importBatch', () => {
  it('importa, ignora duplicados (do banco e do próprio lote) e linhas sem valor', async () => {
    await StatementImportRepository.importBatch(db, [item(1, 'Padaria Central')], defaults);

    const result = await StatementImportRepository.importBatch(
      db,
      [
        item(1, 'Padaria Central'), // já importado
        item(2, 'Posto Avenida'),
        item(2, 'Posto Avenida'), // repetido no mesmo arquivo
        item(3, 'Saldo informativo', 0),
      ],
      defaults
    );

    expect(result).toEqual({ importedCount: 1, duplicateCount: 2 });
    expect(await countImported()).toBe(2);
  });

  it('falha no 3º item desfaz o lote inteiro: sem lançamentos, sem regras, saldos intactos', async () => {
    const balancesBefore = await sumBalances();
    const original = TransactionRepository.insertWithinTransaction.bind(TransactionRepository);
    let calls = 0;
    jest
      .spyOn(TransactionRepository, 'insertWithinTransaction')
      .mockImplementation(async (...args) => {
        calls++;
        if (calls === 3) throw new Error('falha simulada');
        return original(...args);
      });

    await expect(
      StatementImportRepository.importBatch(
        db,
        [item(1, 'Padaria Central'), item(2, 'Posto Avenida'), item(3, 'Farmácia Bairro')],
        defaults
      )
    ).rejects.toThrow('falha simulada');

    expect(await countImported()).toBe(0);
    const rules = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM category_rules');
    expect(rules!.n).toBe(0);
    expect(await sumBalances()).toBe(balancesBefore);
    // Cache de regras não pode guardar regras que o ROLLBACK desfez
    expect(await CategoryRulesRepository.match(db, 'Padaria Central')).toBeNull();
  });

  it('usa ícone e cor da categoria da regra, não da categoria padrão', async () => {
    await CategoryRulesRepository.learn(db, 'mercadinho bom preço', 'cat-mercado', 'Mercado');

    await StatementImportRepository.importBatch(db, [item(1, 'Mercadinho Bom Preço')], defaults);

    const row = await db.getFirstAsync<{
      category_id: string;
      category_icon: string;
      category_color: string;
    }>('SELECT category_id, category_icon, category_color FROM transactions WHERE import_hash = ?', [
      'hash-1',
    ]);
    expect(row).toEqual({ category_id: 'cat-mercado', category_icon: 'cart', category_color: '#22AA22' });
  });

  it('grava o cartão quando informado (compra no crédito não mexe em saldo)', async () => {
    await db.runAsync(
      `INSERT INTO credit_cards (id, name, credit_limit, closing_day, due_day, color, created_at)
       VALUES ('cc-1', 'Cartão', 1000, 5, 12, '#8B5CF6', ?)`,
      [Date.now()]
    );
    const balancesBefore = await sumBalances();

    await StatementImportRepository.importBatch(db, [item(1, 'Loja Online')], {
      ...defaults,
      creditCardId: 'cc-1',
    });

    const row = await db.getFirstAsync<{ credit_card_id: string | null }>(
      'SELECT credit_card_id FROM transactions WHERE import_hash = ?',
      ['hash-1']
    );
    expect(row!.credit_card_id).toBe('cc-1');
    expect(await sumBalances()).toBe(balancesBefore);
  });

  it('OFX: o FITID vira external_id e o mesmo FITID nunca entra duas vezes, mesmo com hash diferente', async () => {
    const ofx = `<OFX><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261105<TRNAMT>-45.90<FITID>ABC123<MEMO>Padaria Central</STMTTRN></OFX>`;
    const [parsed] = parseOFX(ofx);
    expect(parsed.externalId).toBe('ABC123');

    await StatementImportRepository.importBatch(db, [parsed], defaults);
    const again = await StatementImportRepository.importBatch(db, [{ ...parsed, importHash: 'outro-hash' }], defaults);

    expect(again).toEqual({ importedCount: 0, duplicateCount: 1 });
    const row = await db.getFirstAsync<{ external_id: string }>('SELECT external_id FROM transactions WHERE import_hash IS NOT NULL');
    expect(row?.external_id).toBe('ABC123');
  });
});
