import { WALLET_INSTITUTIONS } from './institutions';
import { Institution, NotificationIntent } from './types';

/**
 * Intenção de uma notificação a partir do título + texto já normalizados
 * (`normalizeText`). A ordem importa: "Pagamento recebido … da sua fatura" é
 * pagamento de fatura, não entrada; "Você recebeu um Pix" é entrada, não saída.
 */
const RULES: [NotificationIntent, RegExp][] = [
  ['pagamento_fatura', /\bpagamento\b.*\bfatura\b|\bfatura\b.*\bpag(a|o|amento)\b/],
  ['transferencia_propria', /\b(guard(ou|ad[ao])|resgat(ou|e|ad[ao])|caixinhas?)\b/],
  ['entrada', /\b(recebeu|recebid[ao]|recebemos|estorn(o|ad[ao]))\b/],
  ['saida_pix_ted', /\b(pix|transferencia|ted|doc|boleto|enviou|enviad[ao])\b/],
  ['compra', /\b(compra|pagou|pagamento)\b/],
];

export function classifyIntent(institution: Institution, body: string): NotificationIntent | null {
  for (const [intent, pattern] of RULES) {
    if (pattern.test(body)) return intent;
  }
  // A carteira só notifica pagamento por aproximação ("R$ 32,50 com Visa •••• 1234")
  return WALLET_INSTITUTIONS.has(institution) ? 'compra' : null;
}
