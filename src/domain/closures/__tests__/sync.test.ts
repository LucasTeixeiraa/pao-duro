import { closuresToSyncItems, mirrorPartnerClosure, planClosureMerge, ClosureSyncItem } from '../sync';
import { Closure } from '../types';

const mine = (id: string, itemIds: string[], confirmedAt: number, extra: Partial<Closure> = {}): Closure => ({
  id,
  kind: 'couple_settlement',
  scopeMode: 'open_until',
  periodStart: '2026-11-01',
  periodEnd: '2026-11-20',
  status: 'confirmed',
  itemCount: itemIds.length,
  myPaid: 300,
  partnerPaid: 100,
  netReceiver: 'me',
  netAmount: 100,
  transferTransactionId: 'tx-acerto',
  accountId: 'acc-1',
  snapshot: { version: 1, origin: 'me', itemIds, weightsByMonth: { '2026-11': 50 } },
  createdAt: confirmedAt,
  confirmedAt,
  ...extra,
});

const remote = (id: string, itemIds: string[], confirmedAt: number, extra: Partial<ClosureSyncItem> = {}): ClosureSyncItem => ({
  id,
  scopeMode: 'open_until',
  periodStart: '2026-11-01',
  periodEnd: '2026-11-20',
  status: 'confirmed',
  itemIds,
  myPaid: 300,
  partnerPaid: 100,
  netReceiver: 'me',
  netAmount: 100,
  weightsByMonth: { '2026-11': 50 },
  createdAt: confirmedAt,
  confirmedAt,
  ...extra,
});

describe('closuresToSyncItems', () => {
  it('envia só acertos do casal confirmados aqui (não o fechamento do mês nem o espelho)', () => {
    const items = closuresToSyncItems([
      mine('c1', ['a'], 10),
      mine('m1', [], 20, { kind: 'month_close' }),
      mine('p1', ['b'], 30, { snapshot: { version: 1, origin: 'partner', itemIds: ['b'] } }),
      mine('legacy', ['z'], 5, { snapshot: null, scopeMode: 'legacy_month' }),
    ]);
    expect(items.map((i) => i.id)).toEqual(['c1', 'legacy']);
    expect(items[0]).toMatchObject({ itemIds: ['a'], myPaid: 300, netReceiver: 'me', status: 'confirmed' });
  });
});

describe('mirrorPartnerClosure', () => {
  it('inverte o ponto de vista e não traz conta nem lançamento de acerto', () => {
    expect(mirrorPartnerClosure(remote('r1', ['a', 'b'], 10))).toMatchObject({
      id: 'r1',
      kind: 'couple_settlement',
      myPaid: 100,
      partnerPaid: 300,
      netReceiver: 'partner',
      itemCount: 2,
      transferTransactionId: null,
      accountId: null,
      snapshot: { version: 1, origin: 'partner', itemIds: ['a', 'b'], weightsByMonth: { '2026-11': 50 } },
    });
  });
});

describe('planClosureMerge', () => {
  it('lote novo da outra pessoa sem conflito entra como espelho', () => {
    const plan = planClosureMerge([mine('c1', ['a'], 10)], [remote('r1', ['b', 'c'], 20)]);
    expect(plan.insert.map((c) => c.id)).toEqual(['r1']);
    expect(plan.revert).toEqual([]);
    expect(plan.divergences).toEqual([]);
  });

  it('o primeiro confirmado vence; conflito vira divergência e nada é mesclado', () => {
    const local = [mine('c1', ['a', 'b'], 10)];
    const later = planClosureMerge(local, [remote('r1', ['b', 'c'], 20)]);
    expect(later.insert).toEqual([]);
    expect(later.divergences).toEqual([{ localId: 'c1', remoteId: 'r1', winner: 'local' }]);

    const earlier = planClosureMerge(local, [remote('r0', ['a'], 5)]);
    expect(earlier.insert).toEqual([]);
    expect(earlier.divergences).toEqual([{ localId: 'c1', remoteId: 'r0', winner: 'remote' }]);
  });

  it('empate no horário: vence o menor id', () => {
    const plan = planClosureMerge([mine('b-local', ['a'], 10)], [remote('a-remote', ['a'], 10)]);
    expect(plan.divergences).toEqual([{ localId: 'b-local', remoteId: 'a-remote', winner: 'remote' }]);
  });

  it('lote desfeito do lado de lá é desfeito no espelho daqui', () => {
    const mirrored = mirrorPartnerClosure(remote('r1', ['b'], 20));
    const plan = planClosureMerge([mirrored], [remote('r1', ['b'], 20, { status: 'reverted' })]);
    expect(plan).toEqual({ insert: [], revert: ['r1'], divergences: [] });
  });

  it('nunca desfaz um lote confirmado aqui; lote já conhecido não duplica', () => {
    const own = mine('settlement-2026-10', ['a'], 10, { scopeMode: 'legacy_month' });
    const plan = planClosureMerge(
      [own, mirrorPartnerClosure(remote('r1', ['b'], 20))],
      [remote('settlement-2026-10', ['a'], 12, { status: 'reverted' }), remote('r1', ['b'], 20)]
    );
    expect(plan).toEqual({ insert: [], revert: [], divergences: [] });
  });

  it('lote desfeito lá que nunca entrou aqui é ignorado; lote local desfeito não conflita', () => {
    const local = [mine('c1', ['a'], 10, { status: 'reverted' })];
    const plan = planClosureMerge(local, [remote('r1', ['a'], 20), remote('r2', ['x'], 30, { status: 'reverted' })]);
    expect(plan.insert.map((c) => c.id)).toEqual(['r1']);
    expect(plan.divergences).toEqual([]);
  });
});
