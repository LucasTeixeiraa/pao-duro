import { extractLastDigits, extractMerchant, IssuerParser } from './common';
import { ParsedFields } from '../types';

/**
 * Carteiras não dizem se foi crédito ou débito: a modalidade fica vazia e vem do
 * emissor quando as duas notificações são fundidas (`coalesce.ts`).
 */
function walletFields(merchant: string, text: string, amountCents: number): ParsedFields {
  const fields: ParsedFields = { amountCents, merchant, modality: null };
  const lastDigits = extractLastDigits(text);
  if (lastDigits) fields.lastDigits = lastDigits;
  return fields;
}

/** "Pagamento de R$ 32,50 em RESTAURANTE com cartão •••• 5555" */
export const parseSamsungWallet: IssuerParser = ({ text, amountCents }) =>
  walletFields(extractMerchant(text), text, amountCents);

/** Título = estabelecimento; texto = "R$ 32,50 com Visa •••• 1234" */
export const parseGoogleWallet: IssuerParser = ({ title, text, amountCents }) =>
  walletFields(title.trim(), text, amountCents);
