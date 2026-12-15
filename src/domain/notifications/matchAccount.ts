import { WALLET_INSTITUTIONS } from './institutions';
import { Institution, Modality } from './types';

/** Conta como o vínculo a enxerga (`accounts.institution`/`modality`, v18). */
export interface AccountLink {
  id: string;
  institution: Institution | null;
  modality: Modality | null;
  isActive: boolean;
}

/** Cartão como o vínculo o enxerga (`credit_cards.institution`, v18). */
export interface CardLink {
  id: string;
  institution: Institution | null;
  lastDigits: string | null;
  isActive: boolean;
}

export interface AccountMatch {
  accountId: string | null;
  creditCardId: string | null;
}

const NONE: AccountMatch = { accountId: null, creditCardId: null };

const only = <T extends { id: string }>(list: T[]): string | null => (list.length === 1 ? list[0].id : null);

/**
 * Para onde vai a notificação: instituição + modalidade decidem; os 4 últimos
 * dígitos só desempatam. Na dúvida não chuta (o item fica para o usuário escolher).
 */
export function matchAccount(
  n: { institution: Institution; modality: Modality | null; lastDigits?: string | null },
  accounts: AccountLink[],
  cards: CardLink[]
): AccountMatch {
  const activeCards = cards.filter((c) => c.isActive);

  // Carteira sem fusão: só os dígitos dizem qual cartão (de qualquer emissor)
  if (WALLET_INSTITUTIONS.has(n.institution)) {
    if (!n.lastDigits) return NONE;
    return { accountId: null, creditCardId: only(activeCards.filter((c) => c.lastDigits === n.lastDigits)) };
  }

  if (n.modality === 'credito') {
    const ofInstitution = activeCards.filter((c) => c.institution === n.institution);
    // Um só cartão do emissor vale mesmo com dígitos diferentes (cartão virtual)
    if (ofInstitution.length <= 1) return { accountId: null, creditCardId: only(ofInstitution) };
    if (!n.lastDigits) return NONE;
    return { accountId: null, creditCardId: only(ofInstitution.filter((c) => c.lastDigits === n.lastDigits)) };
  }

  const wanted = (m: Modality | null) =>
    n.modality === 'voucher' || n.modality === 'total' ? m === n.modality : m === 'conta' || m === null;
  const candidates = accounts.filter((a) => a.isActive && a.institution === n.institution && wanted(a.modality));
  return { accountId: only(candidates), creditCardId: null };
}
