import { extractMerchant, IssuerParser } from './common';

/**
 * Swile: dois saldos, duas contas. "Swile Total" é o saldo livre; Refeição e
 * Alimentação (e qualquer saldo sem nome) caem no voucher.
 */
export const parseSwile: IssuerParser = ({ text, body, amountCents }) => ({
  amountCents,
  merchant: extractMerchant(text),
  modality: /\b(swile )?total\b/.test(body) ? 'total' : 'voucher',
});
