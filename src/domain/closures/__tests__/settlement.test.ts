import {
  canRevertClosure,
  computeSettlementPreview,
  selectOpenItems,
  validateSettlement,
} from '../settlement';
import { Closure, SharedItem } from '../types';

const item = (id: string, date: string, amount: number, extra: Partial<SharedItem> = {}): SharedItem => ({
  id,
  date,
  amount,
  paidBy: 'me',
  isShared: true,
  settlementId: null,
  ...extra,
});

const closure = (id: string, extra: Partial<Closure> = {}): Closure => ({
  id,
  kind: 'couple_settlement',
  scopeMode: 'open_until',
  periodStart: '2026-10-01',
  periodEnd: '2026-10-31',
  status: 'confirmed',
  itemCount: 1,
  myPaid: 0,
  partnerPaid: 0,
  netReceiver: 'none',
  netAmount: 0,
  transferTransactionId: null,
  accountId: null,
  snapshot: null,
  createdAt: 1,
  confirmedAt: 1,
  ...extra,
});

describe('selectOpenItems', () => {
  const items = [
    item('a', '2026-10-05T10:00', 100),
    item('b', '2026-11-02', 50),
    item('c', '2026-11-20T08:30', 30),
    item('d', '2026-11-03', 40, { settlementId: 'old' }),
    item('e', '2026-11-04', 70, { isShared: false }),
    item('f', '2026-11-05', 10, { settlementId: '' }),
  ];

  it('open_until: tudo em aberto até a data (inclusive), em ordem de data', () => {
    expect(selectOpenItems(items, { mode: 'open_until', until: '2026-11-20' }).map((i) => i.id)).toEqual([
      'a', 'b', 'f', 'c',
    ]);
  });

  it('ignora o que já está num acerto e o que não é dividido', () => {
    const ids = selectOpenItems(items, { mode: 'open_until', until: '2026-12-31' }).map((i) => i.id);
    expect(ids).not.toContain('d');
    expect(ids).not.toContain('e');
  });

  it('custom_range: só dentro do período', () => {
    expect(
      selectOpenItems(items, { mode: 'custom_range', start: '2026-11-01', end: '2026-11-19' }).map((i) => i.id)
    ).toEqual(['b', 'f']);
  });
});

describe('computeSettlementPreview', () => {
  it('usa o peso de cada mês e o percentual próprio do lançamento, em centavos', () => {
    const p = computeSettlementPreview(
      [
        item('a', '2026-10-05', 100), // out: 60% meu
        item('b', '2026-11-02', 50, { paidBy: 'partner' }), // nov: 40% meu
        item('c', '2026-11-03', 33.33, { customMyWeightPct: 50 }),
      ],
      { '2026-10': 60, '2026-11': 40 }
    );
    // minha parte: 60,00 + 20,00 + 16,67 (round de 1666,5) = 96,67
    expect(p).toMatchObject({
      itemIds: ['a', 'b', 'c'],
      itemCount: 3,
      periodStart: '2026-10-05',
      periodEnd: '2026-11-03',
      months: ['2026-10', '2026-11'],
      totalShared: 183.33,
      myPaid: 133.33,
      partnerPaid: 50,
      myFairShare: 96.67,
      partnerFairShare: 86.66,
      netReceiver: 'me',
      netAmount: 36.66,
      weightsByMonth: { '2026-10': 60, '2026-11': 40 },
    });
  });

  it('mês sem peso conhecido usa 50%', () => {
    const p = computeSettlementPreview([item('a', '2026-09-01', 10, { paidBy: 'partner' })], {});
    expect(p).toMatchObject({ myFairShare: 5, netReceiver: 'partner', netAmount: 5 });
    expect(p.weightsByMonth).toEqual({ '2026-09': 50 });
  });

  it('sem itens: zerado e sem período', () => {
    expect(computeSettlementPreview([], {})).toMatchObject({
      itemCount: 0, periodStart: null, periodEnd: null, netReceiver: 'none', netAmount: 0,
    });
  });
});

describe('validateSettlement', () => {
  const today = '2026-11-24';
  const preview = computeSettlementPreview([item('a', '2026-11-10', 100, { paidBy: 'partner' })], { '2026-11': 50 });

  it('lote válido pode ser confirmado', () => {
    const v = validateSettlement({ scope: { mode: 'open_until', until: today }, preview, closures: [], today });
    expect(v).toEqual({ blocking: [], warnings: [], requiresAck: false, canConfirm: true });
  });

  it('bloqueia sem itens', () => {
    const empty = computeSettlementPreview([], {});
    const v = validateSettlement({ scope: { mode: 'open_until', until: today }, preview: empty, closures: [], today });
    expect(v.blocking).toEqual(['no_items']);
    expect(v.canConfirm).toBe(false);
  });

  it('bloqueia período inválido (início depois do fim, data no futuro ou malformada)', () => {
    const run = (scope: Parameters<typeof validateSettlement>[0]['scope']) =>
      validateSettlement({ scope, preview, closures: [], today }).blocking;
    expect(run({ mode: 'custom_range', start: '2026-11-20', end: '2026-11-01' })).toContain('invalid_period');
    expect(run({ mode: 'open_until', until: '2026-12-01' })).toContain('invalid_period');
    expect(run({ mode: 'custom_range', start: '2026-11', end: '2026-11-30' })).toContain('invalid_period');
  });

  it('bloqueia período escolhido que se sobrepõe a um lote confirmado', () => {
    const closures = [
      closure('c1', { periodStart: '2026-11-01', periodEnd: '2026-11-15' }),
      closure('rev', { periodStart: '2026-11-16', periodEnd: '2026-11-20', status: 'reverted' }),
      closure('mc', { kind: 'month_close', periodStart: '2026-11-01', periodEnd: '2026-11-30' }),
    ];
    const overlap = validateSettlement({
      scope: { mode: 'custom_range', start: '2026-11-10', end: '2026-11-20' }, preview, closures, today,
    });
    expect(overlap.blocking).toEqual(['overlap']);
    // lote desfeito e fechamento do mês não contam
    const free = validateSettlement({
      scope: { mode: 'custom_range', start: '2026-11-16', end: '2026-11-20' }, preview, closures, today,
    });
    expect(free.blocking).toEqual([]);
  });

  it('open_until avisa (sem bloquear) itens com data anterior ao último acerto', () => {
    const late = computeSettlementPreview([item('x', '2026-10-20', 10)], {});
    const v = validateSettlement({
      scope: { mode: 'open_until', until: today }, preview: late, closures: [closure('c1')], today,
    });
    expect(v.blocking).toEqual([]);
    expect(v.warnings).toEqual(['backdated_items']);
    expect(v.canConfirm).toBe(true);
  });

  it('saldo insuficiente pede ciência explícita, não bloqueia', () => {
    const base = { scope: { mode: 'open_until', until: today } as const, preview, closures: [], today, accountBalance: 20 };
    const v = validateSettlement(base);
    expect(v).toMatchObject({ blocking: [], warnings: ['insufficient_balance'], requiresAck: true, canConfirm: false });
    expect(validateSettlement({ ...base, acknowledged: true }).canConfirm).toBe(true);
  });

  it('saldo só importa quando eu pago o acerto', () => {
    const iReceive = computeSettlementPreview([item('a', '2026-11-10', 100)], { '2026-11': 50 });
    const v = validateSettlement({
      scope: { mode: 'open_until', until: today }, preview: iReceive, closures: [], today, accountBalance: 0,
    });
    expect(v.requiresAck).toBe(false);
  });
});

describe('canRevertClosure', () => {
  const older = closure('c1', { confirmedAt: 100 });
  const newer = closure('c2', { confirmedAt: 200, periodStart: '2026-11-01', periodEnd: '2026-11-15' });
  const month = closure('m1', { kind: 'month_close', confirmedAt: 300 });

  it('só o lote mais recente de cada tipo pode ser desfeito', () => {
    const all = [older, newer, month];
    expect(canRevertClosure(newer, all)).toEqual({ allowed: true });
    expect(canRevertClosure(older, all)).toEqual({ allowed: false, reason: 'not_latest' });
    // tipos independentes: o fechamento do mês não trava o acerto
    expect(canRevertClosure(month, all)).toEqual({ allowed: true });
  });

  it('lote desfeito não conta como mais recente', () => {
    const revertedNewer = { ...newer, status: 'reverted' as const };
    expect(canRevertClosure(older, [older, revertedNewer])).toEqual({ allowed: true });
    expect(canRevertClosure(revertedNewer, [older, revertedNewer])).toEqual({
      allowed: false, reason: 'not_confirmed',
    });
  });

  it('acerto confirmado pela outra pessoa só ela desfaz', () => {
    const fromPartner = closure('p1', {
      confirmedAt: 500,
      snapshot: { version: 1, origin: 'partner', itemIds: ['a'] },
    });
    expect(canRevertClosure(fromPartner, [older, fromPartner])).toEqual({
      allowed: false, reason: 'partner_origin',
    });
  });

  it('lote mais novo da outra pessoa não trava o meu (só conta o que este aparelho confirmou)', () => {
    const fromPartner = closure('p1', {
      confirmedAt: 900,
      snapshot: { version: 1, origin: 'partner', itemIds: ['z'] },
    });
    expect(canRevertClosure(newer, [older, newer, fromPartner])).toEqual({ allowed: true });
  });
});
