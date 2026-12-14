import { ParsedFields, NotificationIntent, Modality } from '../types';

/** Entrada de um parser de emissor. `body` é título + texto normalizados. */
export interface ParserInput {
  title: string;
  text: string;
  body: string;
  intent: NotificationIntent;
  amountCents: number;
}

export type IssuerParser = (input: ParserInput) => ParsedFields;

const AMOUNT = /R\$\s*[\d.]+(?:,\d{1,2})?/;
/** Onde o estabelecimento/contraparte começa: "em X", "para X", "de X". */
const MERCHANT_START = /\s(?:em|para|de)\s+(.+)$/i;
/** Onde ele termina: o resto da frase fala do cartão, da data ou do saldo. */
const MERCHANT_END = /\s+(?:com\b|para o cart|no cart|em \d|aprovad|via\b)/i;

/** Estabelecimento ou contraparte depois do valor; '' quando não há. */
export function extractMerchant(text: string): string {
  const amount = AMOUNT.exec(text);
  if (!amount) return '';
  const after = text.slice(amount.index + amount[0].length);
  const start = MERCHANT_START.exec(after);
  if (!start) return '';
  let merchant = start[1];
  const end = MERCHANT_END.exec(merchant);
  if (end) merchant = merchant.slice(0, end.index);
  return merchant.replace(/[\s.:;,]+$/, '').trim();
}

const LAST_DIGITS = [/\bfinal\s+(\d{4})\b/i, /[•*·]{2,}\s*(\d{4})\b/];

export function extractLastDigits(text: string): string | undefined {
  for (const pattern of LAST_DIGITS) {
    const match = pattern.exec(text);
    if (match) return match[1];
  }
  return undefined;
}

/** Modalidade num banco comum: compra no crédito (padrão) ou débito; o resto é conta. */
export function bankModality(intent: NotificationIntent, body: string): Modality {
  if (intent === 'pagamento_fatura') return 'credito';
  if (intent !== 'compra') return 'conta';
  return /\bdebito\b/.test(body) ? 'debito' : 'credito';
}

/**
 * Parser padrão dos bancos (Nubank, Itaú, BB, Caixa, BTG). Os formatos
 * conhecidos cabem todos aqui; quando um texto real divergir, crie o arquivo do
 * emissor em `parsers/` com o caso no teste.
 */
export const parseBank: IssuerParser = ({ text, body, intent, amountCents }) => {
  const fields: ParsedFields = {
    amountCents,
    merchant: extractMerchant(text),
    modality: bankModality(intent, body),
  };
  const lastDigits = extractLastDigits(text);
  if (lastDigits) fields.lastDigits = lastDigits;
  return fields;
};
