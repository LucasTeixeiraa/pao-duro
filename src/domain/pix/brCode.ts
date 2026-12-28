/**
 * Pix "copia e cola" (BR Code estático), no formato do manual do Banco Central:
 * campos EMV `id + tamanho + valor` e CRC-16 no fim. Puro, sem rede.
 */
export type PixKeyType = 'cpf' | 'cnpj' | 'phone' | 'email' | 'random';

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;

/** Só letras, números e pontuação simples: vários bancos recusam acento. */
const plain = (text: string, max: number) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();

/** CRC-16/CCITT-FALSE em 4 dígitos hexadecimais. */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function buildPixCode(input: {
  /** Já normalizada por `parsePixKey` */
  key: string;
  name: string;
  city?: string;
  amountCents?: number;
  description?: string;
}): string {
  const { key, amountCents } = input;
  const description = plain(input.description ?? '', Math.max(0, 99 - 22 - key.length - 4));
  const account =
    field('00', 'br.gov.bcb.pix') + field('01', key) + (description ? field('02', description) : '');
  const body =
    field('00', '01') +
    field('26', account) +
    field('52', '0000') +
    field('53', '986') +
    (amountCents && amountCents > 0 ? field('54', (amountCents / 100).toFixed(2)) : '') +
    field('58', 'BR') +
    field('59', plain(input.name, 25) || 'RECEBEDOR') +
    field('60', plain(input.city ?? '', 15) || 'BRASIL') +
    field('62', field('05', '***')) +
    '6304';
  return body + crc16(body);
}

/** Dígitos verificadores de CPF (11) e CNPJ (14). */
function hasValidDigits(digits: string, weights: number[][]): boolean {
  if (/^(\d)\1+$/.test(digits)) return false;
  return weights.every((w) => {
    const rest = w.reduce((sum, weight, i) => sum + weight * Number(digits[i]), 0) % 11;
    return Number(digits[w.length]) === (rest < 2 ? 0 : 11 - rest);
  });
}
const CPF_WEIGHTS = [
  [10, 9, 8, 7, 6, 5, 4, 3, 2],
  [11, 10, 9, 8, 7, 6, 5, 4, 3, 2],
];
const CNPJ_WEIGHTS = [
  [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
  [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2],
];

/** Reconhece o tipo da chave digitada e devolve como ela vai no código; null se não for chave. */
export function parsePixKey(text: string): { type: PixKeyType; key: string } | null {
  const value = text.trim();
  if (value.includes('@')) {
    const email = value.toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 77 ? { type: 'email', key: email } : null;
  }
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) return { type: 'random', key: value.toLowerCase() };
  if (!/^[+\d().\-/\s]+$/.test(value)) return null;

  const digits = value.replace(/\D/g, '');
  if (digits.length === 14 && hasValidDigits(digits, CNPJ_WEIGHTS)) return { type: 'cnpj', key: digits };
  if (digits.length === 11 && !value.startsWith('+') && hasValidDigits(digits, CPF_WEIGHTS)) {
    return { type: 'cpf', key: digits };
  }
  // Celular: DDD + 9 + 8 dígitos, com ou sem +55
  const local = digits.length === 13 && digits.startsWith('55') ? digits.slice(2) : digits;
  return /^[1-9]{2}9\d{8}$/.test(local) ? { type: 'phone', key: `+55${local}` } : null;
}
