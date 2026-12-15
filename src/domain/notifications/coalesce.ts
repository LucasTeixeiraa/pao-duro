import { WALLET_INSTITUTIONS } from './institutions';
import { merchantsSimilar } from '../matching/findMatches';
import { Institution } from './types';

export { merchantsSimilar };

/** Wallet e emissor notificam a mesma compra com até 3 minutos de diferença. */
export const COALESCE_WINDOW_MS = 180_000;

export interface CoalesceCandidate {
  id: string;
  institution: Institution;
  amountCents: number;
  occurredAt: number;
  merchantNorm: string;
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
