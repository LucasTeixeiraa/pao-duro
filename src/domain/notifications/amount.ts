/**
 * Primeiro valor em reais do texto ("R$ 1.234,56"), em centavos inteiros.
 * Lê os dígitos direto, sem passar por número de ponto flutuante.
 */
const BRL = /R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/;

export function parseAmountToCents(text: string): number | null {
  const match = BRL.exec(text);
  if (!match) return null;
  const reais = Number(match[1].replace(/\./g, ''));
  const cents = Number((match[2] ?? '0').padEnd(2, '0'));
  if (!Number.isSafeInteger(reais)) return null;
  return reais * 100 + cents;
}
