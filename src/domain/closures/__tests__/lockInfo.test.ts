import { describeTransactionLock, formatClosurePeriod } from '../lockInfo';
import { Closure } from '../types';

const closure = (id: string, extra: Partial<Closure> = {}): Closure => ({
  id,
  kind: 'couple_settlement',
  scopeMode: 'open_until',
  periodStart: '2026-11-02',
  periodEnd: '2026-11-24',
  status: 'confirmed',
  itemCount: 2,
  myPaid: 100,
  partnerPaid: 20,
  netReceiver: 'me',
  netAmount: 40,
  transferTransactionId: 'tx-acerto',
  accountId: 'acc',
  snapshot: { version: 1, origin: 'me', itemIds: ['a', 'b'] },
  createdAt: 1,
  confirmedAt: 1,
  ...extra,
});

describe('formatClosurePeriod', () => {
  it('mostra o ano só no fim quando o período está num ano só', () => {
    expect(formatClosurePeriod('2026-11-02', '2026-11-24')).toBe('02/11 a 24/11/2026');
    expect(formatClosurePeriod('2025-12-20', '2026-01-10')).toBe('20/12/2025 a 10/01/2026');
    expect(formatClosurePeriod('2026-11-24', '2026-11-24')).toBe('24/11/2026');
  });
});

describe('describeTransactionLock', () => {
  const closures = [
    closure('c1'),
    closure('m1', { kind: 'month_close', scopeMode: 'custom_range', periodStart: '2026-11-01', periodEnd: '2026-11-30', transferTransactionId: null }),
  ];

  it('item acertado: travado, com período do lote e caminho para desfazer', () => {
    const info = describeTransactionLock({ id: 'a', settlementId: 'c1' }, closures);
    expect(info).toMatchObject({ kind: 'settled', closureId: 'c1', periodLabel: '02/11 a 24/11/2026' });
    expect(info?.message).toMatch(/A Dois › Cálculo do ajuste/);
  });

  it('aviso de exclusão fala de excluir, não do que continua editável', () => {
    const info = describeTransactionLock({ id: 'a', settlementId: 'c1' }, closures);
    expect(info?.deleteMessage).toMatch(/excluir/i);
    expect(info?.deleteMessage).toMatch(/A Dois › Cálculo do ajuste/);
    expect(info?.deleteMessage).not.toMatch(/editáve/);
    const transfer = describeTransactionLock({ id: 'tx-acerto' }, closures);
    expect(transfer?.deleteMessage).toMatch(/excluir/i);
  });

  it('lançamento do próprio acerto: não edita nem exclui pelo Extrato', () => {
    expect(describeTransactionLock({ id: 'tx-acerto' }, closures)).toMatchObject({
      kind: 'settlement_transfer',
      closureId: 'c1',
    });
  });

  it('mês fechado: só aviso', () => {
    expect(describeTransactionLock({ id: 'x', closureId: 'm1' }, closures)).toMatchObject({
      kind: 'month_closed',
      periodLabel: '01/11 a 30/11/2026',
    });
  });

  it('acerto vale mais que o fechamento do mês; lote desfeito não trava', () => {
    expect(describeTransactionLock({ id: 'a', settlementId: 'c1', closureId: 'm1' }, closures)?.kind).toBe('settled');
    const reverted = [closure('c1', { status: 'reverted' })];
    expect(describeTransactionLock({ id: 'tx-acerto' }, reverted)).toBeNull();
    expect(describeTransactionLock({ id: 'q' }, closures)).toBeNull();
  });

  it('item marcado com lote que não está na lista (sync pendente) continua travado', () => {
    expect(describeTransactionLock({ id: 'a', settlementId: 'settlement-2026-10' }, [])).toMatchObject({
      kind: 'settled',
      periodLabel: null,
    });
  });
});
