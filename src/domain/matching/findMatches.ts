import { TransactionClassification } from '../../types';
import { isExpenseClassification } from '../../utils/classification';
import { normalizeText } from '../../utils/text';

/**
 * Motor único de casamento: decide se um lançamento novo (de notificação,
 * extrato ou comprovante) já existe no app. Toda nova fonte de lançamentos
 * passa por aqui, para nenhuma entrada gerar lançamento duplo.
 */

/** Sentido do dinheiro, comum a lançamentos, notificações e extratos. */
export type MatchDirection = 'entrada' | 'saida' | 'transferencia' | 'fatura' | 'ajuste';

export interface MatchCandidate {
  amountCents: number;
  /** Data civil "AAAA-MM-DD", ou com hora "AAAA-MM-DDTHH:mm". */
  date: string;
  direction: MatchDirection;
  text?: string | null;
  accountId?: string | null;
  externalId?: string | null;
}

export interface MatchTarget extends MatchCandidate {
  id: string;
}

export interface MatchResult {
  id: string;
  reason: 'external_id' | 'similar';
  /** 0 a 1: quanto maior, mais provável. */
  score: number;
}

export interface MatchOptions {
  /** Janela em dias para datas sem hora (padrão 3). */
  windowDays?: number;
  /** Janela em minutos quando os dois lados têm hora (padrão 3). */
  windowMinutes?: number;
  /** Não exigir texto parecido (ex.: notificação sem estabelecimento). */
  ignoreText?: boolean;
}

const DAY_MS = 86_400_000;
const STOP_WORDS = new Set(['ltda', 'eireli', 'comercio', 'com', 'dos', 'das', 'and']);

const tokens = (value: string): Set<string> =>
  new Set(value.split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !STOP_WORDS.has(t)));

/** Mesmo estabelecimento escrito de dois jeitos: um contém o outro, ou metade das palavras bate. */
export function merchantsSimilar(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const ta = tokens(a);
  const tb = tokens(b);
  const smaller = Math.min(ta.size, tb.size);
  if (smaller === 0) return false;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / smaller >= 0.5;
}

/** Sentido de um lançamento salvo, pela classificação. */
export function directionOfClassification(classification: string): MatchDirection {
  if (classification === 'receita') return 'entrada';
  if (classification === 'transferencia_interna') return 'transferencia';
  if (classification === 'pagamento_fatura') return 'fatura';
  if (isExpenseClassification(classification as TransactionClassification)) return 'saida';
  return 'ajuste';
}

const hasTime = (d: string) => d.length > 10;

/** Minutos desde a época, sem fuso (só para diferenças). */
const toMinutes = (d: string): number => {
  const [y, m, day] = d.slice(0, 10).split('-').map(Number);
  const [hh, mm] = hasTime(d) ? d.slice(11, 16).split(':').map(Number) : [0, 0];
  return Date.UTC(y, m - 1, day, hh, mm) / 60_000;
};

const dayGap = (a: string, b: string) =>
  Math.abs(Math.round((toMinutes(a.slice(0, 10)) - toMinutes(b.slice(0, 10))) / (DAY_MS / 60_000)));

export function findMatches(
  candidate: MatchCandidate,
  existing: MatchTarget[],
  options: MatchOptions = {}
): MatchResult[] {
  const windowDays = options.windowDays ?? 3;
  const windowMinutes = options.windowMinutes ?? 3;
  const candText = normalizeText(candidate.text);
  const results: MatchResult[] = [];

  for (const t of existing) {
    if (candidate.externalId && t.externalId) {
      if (candidate.externalId === t.externalId) results.push({ id: t.id, reason: 'external_id', score: 1 });
      continue;
    }
    if (t.amountCents !== candidate.amountCents) continue;
    if (t.direction !== candidate.direction) continue;
    if (candidate.accountId && t.accountId && candidate.accountId !== t.accountId) continue;

    let closeness: number;
    if (hasTime(candidate.date) && hasTime(t.date)) {
      const gap = Math.abs(toMinutes(candidate.date) - toMinutes(t.date));
      if (gap > windowMinutes) continue;
      closeness = 1 - gap / (windowMinutes + 1);
    } else {
      const gap = dayGap(candidate.date, t.date);
      if (gap > windowDays) continue;
      closeness = 1 - gap / (windowDays + 1);
    }

    const tText = normalizeText(t.text);
    const textual = candText && tText ? merchantsSimilar(candText, tText) : null;
    if (textual === false && !options.ignoreText) continue;

    const score = 0.5 + 0.3 * closeness + (textual ? 0.2 : 0);
    results.push({ id: t.id, reason: 'similar', score: Math.round(score * 1000) / 1000 });
  }

  return results.sort((a, b) => b.score - a.score);
}
