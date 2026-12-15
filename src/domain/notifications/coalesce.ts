import { WALLET_INSTITUTIONS } from './institutions';
import { Institution } from './types';

/** Wallet e emissor notificam a mesma compra com até 3 minutos de diferença. */
export const COALESCE_WINDOW_MS = 180_000;

export interface CoalesceCandidate {
  id: string;
  institution: Institution;
  amountCents: number;
  occurredAt: number;
  merchantNorm: string;
}

/** Palavras que não identificam o estabelecimento. */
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

/**
 * Par Wallet ↔ emissor da mesma compra: valor idêntico em centavos, até 3 min e
 * estabelecimento parecido (ou ausente de um lado). Dois emissores, ou duas
 * carteiras, nunca se fundem: são duas compras. Vence o mais próximo no tempo.
 */
export function findCoalescePartner<T extends CoalesceCandidate>(item: CoalesceCandidate, candidates: T[]): T | null {
  const itemIsWallet = WALLET_INSTITUTIONS.has(item.institution);
  let best: T | null = null;
  let bestGap = Infinity;
  for (const c of candidates) {
    if (c.id === item.id) continue;
    if (WALLET_INSTITUTIONS.has(c.institution) === itemIsWallet) continue;
    if (c.amountCents !== item.amountCents) continue;
    const gap = Math.abs(c.occurredAt - item.occurredAt);
    if (gap > COALESCE_WINDOW_MS) continue;
    if (item.merchantNorm && c.merchantNorm && !merchantsSimilar(item.merchantNorm, c.merchantNorm)) continue;
    if (gap < bestGap) {
      best = c;
      bestGap = gap;
    }
  }
  return best;
}
