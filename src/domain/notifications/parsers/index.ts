import { Institution } from '../types';
import { IssuerParser, parseBank } from './common';
import { parseSwile } from './swile';
import { parseGoogleWallet, parseSamsungWallet } from './wallets';

export const PARSERS: Record<Institution, IssuerParser> = {
  nubank: parseBank,
  itau: parseBank,
  bb: parseBank,
  caixa: parseBank,
  btg: parseBank,
  swile: parseSwile,
  samsung_wallet: parseSamsungWallet,
  google_wallet: parseGoogleWallet,
};
