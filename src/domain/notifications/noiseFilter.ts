import { normalizeText } from '../../utils/text';

/**
 * Ruído não transacional que nunca entra na fila. Cada regra recebe o título e o
 * texto já normalizados (minúsculas, sem acento). Ordem importa só para o motivo.
 */
const NOISE_RULES: { reason: string; pattern: RegExp; unlessMovement?: boolean }[] = [
  { reason: 'codigo', pattern: /\b(codigo|token|senha)\b.*\d{4,}|\d{4,}.*\b(codigo|token)\b/ },
  { reason: 'negada', pattern: /\b(recusad[ao]|negad[ao]|nao (foi )?aprovad[ao]|nao autorizad[ao]|bloquead[ao])\b/ },
  // Compras reais às vezes terminam com "Limite disponível: R$ …": só é ruído sem movimentação
  { reason: 'fatura', pattern: /\bfatura\b.*\b(fechou|fechad[ao]|vence|vencimento|disponivel|aberta)\b/, unlessMovement: true },
  { reason: 'limite', pattern: /\blimite\b/, unlessMovement: true },
  { reason: 'promocao', pattern: /\b(aproveite|oferta|promocao|cashback|pre-aprovad[ao]|emprestimo|convite|ganhe|desconto)\b/ },
];

/** Verbos de uma movimentação que de fato aconteceu. */
const MOVEMENT = /\b(compra|pix|transferencia|ted|pagamento|pagou|enviou|recebeu|guardou|resgatou)\b/;

/** Motivo do descarte, ou null quando a notificação pode ser uma movimentação. */
export function detectNoise(title: string, text: string): string | null {
  const body = normalizeText(`${title} ${text}`);
  const isMovement = MOVEMENT.test(body);
  for (const rule of NOISE_RULES) {
    if (rule.unlessMovement && isMovement) continue;
    if (rule.pattern.test(body)) return rule.reason;
  }
  return null;
}
