/** Lotes de fechamento (v15): acerto do casal e fechamento guiado do mês. */
export type ClosureKind = 'couple_settlement' | 'month_close';

/**
 * open_until   = tudo que está em aberto até uma data (padrão)
 * custom_range = período escolhido à mão
 * legacy_month = acerto mensal antigo (couple_settlements), migrado na v15
 */
export type ClosureScopeMode = 'open_until' | 'custom_range' | 'legacy_month';

export type ClosureStatus = 'confirmed' | 'reverted';

export type NetReceiver = 'me' | 'partner' | 'none';

/** Quem confirmou o lote: este aparelho ou a outra pessoa (veio pela sincronização). */
export type ClosureOrigin = 'me' | 'partner';

export interface Closure {
  id: string;
  kind: ClosureKind;
  scopeMode: ClosureScopeMode;
  /** 'YYYY-MM-DD' */
  periodStart: string;
  /** 'YYYY-MM-DD' */
  periodEnd: string;
  status: ClosureStatus;
  itemCount: number;
  myPaid: number;
  partnerPaid: number;
  netReceiver: NetReceiver | null;
  netAmount: number;
  transferTransactionId: string | null;
  accountId: string | null;
  snapshot: ClosureSnapshot | null;
  createdAt: number;
  confirmedAt: number | null;
}

export interface ClosureSnapshot {
  version: 1;
  origin: ClosureOrigin;
  /** Lançamentos vinculados ao lote */
  itemIds: string[];
  /** Peso (minha parte, %) usado em cada mês do lote */
  weightsByMonth?: Record<string, number>;
  /** Dados extras do fechamento do mês (resultado, checklist) */
  monthClose?: MonthCloseSummary;
}

export type ClosureScope =
  | { mode: 'open_until'; until: string }
  | { mode: 'custom_range'; start: string; end: string };

/** Despesa dividida candidata ao acerto (só o que o cálculo precisa). */
export interface SharedItem {
  id: string;
  /** 'YYYY-MM-DD' ou 'YYYY-MM-DDTHH:mm' */
  date: string;
  amount: number;
  paidBy: 'me' | 'partner';
  isShared: boolean;
  settlementId?: string | null;
  /** Minha parte própria do lançamento (%); ausente = peso do mês */
  customMyWeightPct?: number | null;
}

export interface SettlementPreview {
  itemIds: string[];
  itemCount: number;
  /** null quando não há itens */
  periodStart: string | null;
  periodEnd: string | null;
  months: string[];
  totalShared: number;
  myPaid: number;
  partnerPaid: number;
  myFairShare: number;
  partnerFairShare: number;
  netReceiver: NetReceiver;
  netAmount: number;
  weightsByMonth: Record<string, number>;
}

export interface MonthCloseSummary {
  monthKey: string;
  income: number;
  expense: number;
  result: number;
  /** % da receita que sobrou (2 casas); 0 sem receita */
  savedPct: number;
}
