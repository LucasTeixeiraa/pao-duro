import { Closure, ClosureScopeMode, ClosureStatus, NetReceiver } from './types';

/** Acerto do casal no payload E2EE (v3), sempre do ponto de vista de quem enviou. */
export interface ClosureSyncItem {
  id: string;
  scopeMode: ClosureScopeMode;
  periodStart: string;
  periodEnd: string;
  status: ClosureStatus;
  itemIds: string[];
  myPaid: number;
  partnerPaid: number;
  netReceiver: NetReceiver | null;
  netAmount: number;
  weightsByMonth?: Record<string, number>;
  createdAt: number;
  confirmedAt: number | null;
}

export interface ClosureDivergence {
  localId: string;
  remoteId: string;
  /** O primeiro confirmado vence; quem perdeu precisa desfazer o próprio lote */
  winner: 'local' | 'remote';
}

export interface ClosureMergePlan {
  /** Espelhos de lotes da outra pessoa para gravar aqui */
  insert: Closure[];
  /** Espelhos que a outra pessoa desfez */
  revert: string[];
  divergences: ClosureDivergence[];
}

const originOf = (c: Closure) => c.snapshot?.origin ?? 'me';
const itemIdsOf = (c: Closure) => c.snapshot?.itemIds ?? [];
const timeOf = (c: { confirmedAt: number | null; createdAt: number }) => c.confirmedAt ?? c.createdAt;

const flip = (r: NetReceiver | null): NetReceiver | null =>
  r === 'me' ? 'partner' : r === 'partner' ? 'me' : r;

/** Só os acertos do casal confirmados neste aparelho vão no payload (o espelho não volta). */
export function closuresToSyncItems(closures: Closure[]): ClosureSyncItem[] {
  return closures
    .filter((c) => c.kind === 'couple_settlement' && originOf(c) === 'me')
    .map((c) => ({
      id: c.id,
      scopeMode: c.scopeMode,
      periodStart: c.periodStart,
      periodEnd: c.periodEnd,
      status: c.status,
      itemIds: itemIdsOf(c),
      myPaid: c.myPaid,
      partnerPaid: c.partnerPaid,
      netReceiver: c.netReceiver,
      netAmount: c.netAmount,
      weightsByMonth: c.snapshot?.weightsByMonth,
      createdAt: c.createdAt,
      confirmedAt: c.confirmedAt,
    }));
}

/** Lote da outra pessoa visto daqui: pagamentos e recebedor invertidos, sem conta nem lançamento. */
export function mirrorPartnerClosure(item: ClosureSyncItem): Closure {
  return {
    id: item.id,
    kind: 'couple_settlement',
    scopeMode: item.scopeMode,
    periodStart: item.periodStart,
    periodEnd: item.periodEnd,
    status: item.status,
    itemCount: item.itemIds.length,
    myPaid: item.partnerPaid,
    partnerPaid: item.myPaid,
    netReceiver: flip(item.netReceiver),
    netAmount: item.netAmount,
    transferTransactionId: null,
    accountId: null,
    snapshot: {
      version: 1,
      origin: 'partner',
      itemIds: [...item.itemIds],
      ...(item.weightsByMonth ? { weightsByMonth: { ...item.weightsByMonth } } : {}),
    },
    createdAt: item.createdAt,
    confirmedAt: item.confirmedAt,
  };
}

/**
 * Mescla os acertos recebidos. Lote novo sem itens em comum com um lote confirmado
 * daqui entra como espelho; com itens em comum, o primeiro confirmado vence e o
 * conflito vira divergência (nada é desfeito sozinho: há dinheiro envolvido).
 */
export function planClosureMerge(local: Closure[], remote: ClosureSyncItem[]): ClosureMergePlan {
  const plan: ClosureMergePlan = { insert: [], revert: [], divergences: [] };
  const byId = new Map(local.map((c) => [c.id, c]));
  const confirmedLocal = local.filter((c) => c.kind === 'couple_settlement' && c.status === 'confirmed');

  for (const r of remote) {
    const known = byId.get(r.id);
    if (known) {
      // Só a outra pessoa desfaz o lote dela; lote confirmado aqui nunca é desfeito pela sincronização
      if (r.status === 'reverted' && known.status === 'confirmed' && originOf(known) === 'partner') {
        plan.revert.push(r.id);
      }
      continue;
    }
    if (r.status !== 'confirmed') continue;

    const ids = new Set(r.itemIds);
    const conflicts = confirmedLocal.filter((c) => itemIdsOf(c).some((id) => ids.has(id)));
    if (conflicts.length === 0) {
      plan.insert.push(mirrorPartnerClosure(r));
      continue;
    }
    for (const c of conflicts) {
      const remoteFirst = timeOf(r) < timeOf(c) || (timeOf(r) === timeOf(c) && r.id < c.id);
      plan.divergences.push({ localId: c.id, remoteId: r.id, winner: remoteFirst ? 'remote' : 'local' });
    }
  }
  return plan;
}
