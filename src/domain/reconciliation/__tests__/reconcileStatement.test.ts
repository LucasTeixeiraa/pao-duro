import {
  appLinesForAccount,
  reconcileStatement,
  statementLinesFromParsed,
  StatementLine,
  AppLine,
} from '../reconcileStatement';
import type { Transaction } from '../../../types';
import { parseOFXBalance } from '../../../utils/bankStatementParser';

const line = (id: string, cents: number, date: string, dir: 'entrada' | 'saida' = 'saida', externalId?: string): StatementLine => ({
  id, amountCents: cents, date, direction: dir, text: 'Mercado Exemplo', externalId,
});
const app = (id: string, cents: number, date: string, dir: 'entrada' | 'saida' = 'saida', externalId?: string): AppLine => ({
  id, amountCents: cents, date, direction: dir, text: 'Supermercado', accountId: 'acc-1', externalId,
});

describe('reconcileStatement', () => {
  it('separa conciliados, faltando no app e só no app', () => {
    const r = reconcileStatement(
      [line('s1', 5000, '2026-11-10'), line('s2', 1990, '2026-11-12')],
      [app('a1', 5000, '2026-11-11'), app('a2', 7000, '2026-11-11')],
    );
    expect(r.matched).toEqual([{ lineId: 's1', txId: 'a1' }]);
    expect(r.missing.map((l) => l.id)).toEqual(['s2']);
    expect(r.onlyInApp.map((t) => t.id)).toEqual(['a2']);
  });

  it('casa 1-para-1: dois gastos iguais não usam o mesmo lançamento', () => {
    const r = reconcileStatement(
      [line('s1', 1000, '2026-11-10'), line('s2', 1000, '2026-11-10')],
      [app('a1', 1000, '2026-11-10')],
    );
    expect(r.matched).toHaveLength(1);
    expect(r.missing).toHaveLength(1);
  });

  it('prefere o lançamento de data mais próxima', () => {
    const r = reconcileStatement(
      [line('s1', 1000, '2026-11-10')],
      [app('a1', 1000, '2026-11-13'), app('a2', 1000, '2026-11-10')],
    );
    expect(r.matched).toEqual([{ lineId: 's1', txId: 'a2' }]);
  });

  it('casa pelo FITID mesmo com valor ou data diferentes', () => {
    const r = reconcileStatement([line('s1', 1000, '2026-11-10', 'saida', 'F1')], [app('a1', 999, '2026-10-01', 'saida', 'F1')]);
    expect(r.matched).toEqual([{ lineId: 's1', txId: 'a1' }]);
  });

  it('não casa entrada com saída', () => {
    const r = reconcileStatement([line('s1', 1000, '2026-11-10', 'entrada')], [app('a1', 1000, '2026-11-10')]);
    expect(r.matched).toHaveLength(0);
  });

  it('"só no app" considera apenas o período do extrato', () => {
    const r = reconcileStatement(
      [line('s1', 1000, '2026-11-10'), line('s2', 2000, '2026-11-20')],
      [app('a1', 500, '2026-11-15'), app('a2', 500, '2026-12-01'), app('a3', 500, '2026-11-01')],
    );
    expect(r.onlyInApp.map((t) => t.id)).toEqual(['a1']);
  });

  it('extrato vazio não acusa nada', () => {
    expect(reconcileStatement([], [app('a1', 1, '2026-11-10')])).toEqual({ matched: [], missing: [], onlyInApp: [] });
  });
});

describe('parseOFXBalance', () => {
  it('lê o saldo final do LEDGERBAL em centavos', () => {
    expect(parseOFXBalance('<LEDGERBAL><BALAMT>1234.56<DTASOF>20261130</LEDGERBAL>')).toBe(123456);
    expect(parseOFXBalance('<LEDGERBAL>\n<BALAMT>-80,10\n</LEDGERBAL>')).toBe(-8010);
  });
  it('devolve null sem LEDGERBAL', () => {
    expect(parseOFXBalance('<STMTTRN></STMTTRN>')).toBeNull();
  });
});

describe('appLinesForAccount', () => {
  const base = { title: 'X', categoryId: 'c', categoryName: 'c', categoryIcon: 'i', categoryColor: '#000' };
  it('converte lançamentos da conta pelo lado do dinheiro', () => {
    const lines = appLinesForAccount(
      [
        { ...base, id: 'g', amount: 50.5, date: '2026-11-10', classification: 'despesa_variavel', accountId: 'a' },
        { ...base, id: 'r', amount: 100, date: '2026-11-10', classification: 'receita', accountId: 'a' },
        { ...base, id: 'tout', amount: 10, date: '2026-11-10', classification: 'transferencia_interna', accountId: 'a', destinationAccountId: 'b' },
        { ...base, id: 'tin', amount: 20, date: '2026-11-10', classification: 'transferencia_interna', accountId: 'b', destinationAccountId: 'a' },
        { ...base, id: 'fat', amount: 30, date: '2026-11-10', classification: 'pagamento_fatura', accountId: 'a' },
        { ...base, id: 'cc', amount: 40, date: '2026-11-10', classification: 'despesa_variavel', accountId: 'a', creditCardId: 'k' },
        { ...base, id: 'adj', amount: -5, date: '2026-11-10', classification: 'ajuste_saldo', accountId: 'a' },
        { ...base, id: 'out', amount: 1, date: '2026-11-10', classification: 'receita', accountId: 'z' },
      ] as Transaction[],
      'a',
    );
    expect(lines.map((l) => [l.id, l.direction, l.amountCents])).toEqual([
      ['g', 'saida', 5050],
      ['r', 'entrada', 10000],
      ['tout', 'saida', 1000],
      ['tin', 'entrada', 2000],
      ['fat', 'saida', 3000],
    ]);
  });

  it('inclui o que veio de um extrato já importado (sem conta) pela chave de importação', () => {
    const statement = statementLinesFromParsed([
      { id: 'p1', importHash: 'h1', externalId: 'F1', title: 'Padaria', amount: 42.5, date: '2026-12-10', classification: 'despesa_variavel' },
      { id: 'p2', importHash: 'h2', title: 'Pix', amount: 100, date: '2026-12-11', classification: 'receita' },
    ]);
    const app = appLinesForAccount(
      [
        { ...base, id: 'i1', amount: 42.5, date: '2026-12-10', classification: 'despesa_variavel', externalId: 'F1', importHash: 'h1' },
        { ...base, id: 'i2', amount: 100, date: '2026-12-11', classification: 'receita', importHash: 'h2' },
        { ...base, id: 'alheio', amount: 100, date: '2026-12-11', classification: 'receita', importHash: 'zz' },
      ] as Transaction[],
      'a',
      statement,
    );
    expect(app.map((l) => l.id)).toEqual(['i1', 'i2']);
    const r = reconcileStatement(statement, app);
    expect(r.matched).toEqual([
      { lineId: 'p1', txId: 'i1' },
      { lineId: 'p2', txId: 'i2' },
    ]);
    expect(r.missing).toEqual([]);
  });
});

describe('statementLinesFromParsed', () => {
  it('usa o sentido da classificação e o FITID', () => {
    expect(
      statementLinesFromParsed([
        { id: 'p1', importHash: 'h', externalId: 'F', title: 'Loja', amount: 12.34, date: '2026-11-01', classification: 'despesa_variavel' },
      ]),
    ).toEqual([{ id: 'p1', amountCents: 1234, date: '2026-11-01', direction: 'saida', text: 'Loja', externalId: 'F' }]);
  });

  it('sem FITID, usa o hash de importação como chave', () => {
    expect(
      statementLinesFromParsed([
        { id: 'p1', importHash: 'h', title: 'Loja', amount: 1, date: '2026-11-01', classification: 'despesa_variavel' },
      ])[0].externalId,
    ).toBe('h');
  });
});
