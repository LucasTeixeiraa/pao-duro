import { parseAmountToCents } from '../notifications/amount';

/**
 * Comprovante → rascunho de lançamento. Recebe texto já extraído (OCR de
 * imagem/PDF ou texto compartilhado) e nunca inventa: sem valor, devolve null.
 * Quem confirma é o usuário, no Lançar.
 */
export interface ReceiptDraft {
  amountCents: number;
  direction: 'entrada' | 'saida';
  /** AAAA-MM-DD, ou null quando o comprovante não traz data. */
  date: string | null;
  /** HH:mm, ou null. */
  time: string | null;
  /** Recebedor, pagador ou estabelecimento. */
  counterpart: string | null;
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const AMOUNT_LABEL = /^(valor( total| pago| da transa[cç][aã]o)?|total( a pagar| pago)?)\b/i;
const INCOMING = /voc[eê] recebeu|pix recebido|transfer[eê]ncia recebida|recebimento/i;
const LABELS_OUT = new Set(['destino', 'para', 'recebedor', 'favorecido', 'quem recebeu']);
const LABELS_IN = new Set(['de', 'origem', 'pagador', 'quem pagou']);
const COMPANY_SUFFIX = /\s+(ltda|me|eireli|s\.?\/?a\.?|epp)\.?$/i;

const pad = (n: number) => String(n).padStart(2, '0');

function findAmount(lines: string[], text: string): number | null {
  for (let i = 0; i < lines.length; i++) {
    if (!AMOUNT_LABEL.test(lines[i])) continue;
    const here = parseAmountToCents(lines[i]);
    if (here) return here;
    const next = lines[i + 1] ? parseAmountToCents(lines[i + 1]) : null;
    if (next) return next;
  }
  return parseAmountToCents(text);
}

function findDate(text: string): string | null {
  const num = /\b(\d{2})\/(\d{2})\/(\d{4}|\d{2})\b/.exec(text);
  if (num) {
    const year = num[3].length === 2 ? 2000 + Number(num[3]) : Number(num[3]);
    return `${year}-${num[2]}-${num[1]}`;
  }
  const ext = /\b(\d{1,2})\s+(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?\s+(?:de\s+)?(\d{4})\b/i.exec(text);
  if (ext) return `${ext[3]}-${pad(MONTHS.indexOf(ext[2].toLowerCase()) + 1)}-${pad(Number(ext[1]))}`;
  return null;
}

function findTime(text: string): string | null {
  const m = /\b([01]\d|2[0-3]):([0-5]\d)(?::\d{2})?\b/.exec(text);
  return m ? `${m[1]}:${m[2]}` : null;
}

const tidy = (name: string): string => {
  const base = name.replace(COMPANY_SUFFIX, '').trim();
  if (base !== base.toUpperCase()) return base;
  return base.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
};

function findCounterpart(lines: string[], direction: ReceiptDraft['direction']): string | null {
  const labels = direction === 'saida' ? LABELS_OUT : LABELS_IN;
  for (let i = 0; i < lines.length; i++) {
    if (!labels.has(lines[i].toLowerCase())) continue;
    let j = i + 1;
    if (lines[j]?.toLowerCase() === 'nome') j++;
    if (lines[j]) return tidy(lines[j]);
  }
  for (const line of lines) {
    const inline = /\b(?:para|de)\s+(.+?)(?:\s+(?:em|no dia|às)\s+\d.*)?$/i.exec(line);
    if (inline && /voc[eê] (pagou|recebeu|enviou)/i.test(line)) return tidy(inline[1]);
  }
  const first = lines[0];
  if (first && !/\d/.test(first) && !/comprovante|pix|transfer|voc[eê]/i.test(first)) return tidy(first);
  return null;
}

export function parseReceipt(text: string): ReceiptDraft | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const amountCents = findAmount(lines, text);
  if (!amountCents || amountCents <= 0) return null;
  const direction = INCOMING.test(text) ? 'entrada' : 'saida';
  return {
    amountCents,
    direction,
    date: findDate(text),
    time: findTime(text),
    counterpart: findCounterpart(lines, direction),
  };
}
