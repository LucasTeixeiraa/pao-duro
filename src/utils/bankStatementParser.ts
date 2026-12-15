import { getTodayDateString } from './formatters';
import { toCents } from './currencyMath';

export interface ParsedBankTransaction {
  id: string;
  importHash: string;
  /** FITID do OFX: id da transação no banco (vira transactions.external_id). */
  externalId?: string;
  title: string;
  amount: number;
  date: string; // YYYY-MM-DD
  classification: 'receita' | 'despesa_variavel';
  rawDescription?: string;
  bankReference?: string;
  suggestedCategoryId?: string;
  suggestedCategoryName?: string;
}

/**
 * Gera um hash determinístico para deduplicação (date + amount + normalized title)
 */
export const generateImportHash = (
  date: string,
  amount: number,
  title: string
): string => {
  const cleanTitle = title.trim().toLowerCase().replace(/\s+/g, '');
  const fixedAmount = Math.abs(amount).toFixed(2);
  const raw = `${date}_${fixedAmount}_${cleanTitle}`;

  // DJB2 hash simples e rápido em JS
  let hash = 5381;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 33) ^ raw.charCodeAt(i);
  }
  return `hash_${(hash >>> 0).toString(16)}`;
};

/**
 * Limpa títulos poluídos de extrato bancário brasileiro
 * Ex: "COMPRA NO CARTAO - IFOOD *PEDIDO" -> "iFood Pedido"
 */
export const cleanMerchantTitle = (rawTitle: string): string => {
  let title = rawTitle.trim();

  // Remove prefixos bancários comuns
  const prefixes = [
    /^compra\s+(?:no\s+)?(?:cart[aã]o|debito|credito)\s*[-:]?\s*/i,
    /^(?:pix\s+)?(?:enviado|recebido|transferencia)\s*(?:pelo\s+pix)?\s*[-:]?\s*/i,
    /^ted\s+(?:recebida|enviada)\s*[-:]?\s*/i,
    /^doc\s+(?:recebido|enviado)\s*[-:]?\s*/i,
    /^pgto\s+(?:eletr[oô]n(?:ico)?)?\s*[-:]?\s*/i,
    /^pagamento\s+(?:de\s+)?(?:boleto|fatura|t[ií]tulo)\s*[-:]?\s*/i,
    /^dep[oó]sito\s+(?:em\s+dinheiro|em\s+conta)\s*[-:]?\s*/i,
  ];

  for (const prefix of prefixes) {
    title = title.replace(prefix, '');
  }

  // Remove caracteres residuais como asteriscos
  title = title.replace(/[*_#]/g, ' ').replace(/\s+/g, ' ').trim();

  // Capitalização suave
  if (title.length > 2 && title === title.toUpperCase()) {
    title = title
      .split(' ')
      .map(
        (word) =>
          word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
      )
      .join(' ');
  }

  return title || rawTitle.trim();
};

/**
 * Parser de arquivos OFX (Open Financial Exchange) padrão brasileiro
 */
export const parseOFX = (content: string): ParsedBankTransaction[] => {
  const transactions: ParsedBankTransaction[] = [];

  // Encontra blocos <STMTTRN>...</STMTTRN>
  const trnRegex = /<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi;
  let match: RegExpExecArray | null;

  while ((match = trnRegex.exec(content)) !== null) {
    const block = match[1];

    // Extrai campos
    const getTag = (tag: string): string | null => {
      // Tags OFX podem ou não ter tag de fechamento (ex: <TRNAMT>-45.00)
      const tagRegex = new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i');
      const tagMatch = tagRegex.exec(block);
      return tagMatch ? tagMatch[1].trim() : null;
    };

    const rawType = getTag('TRNTYPE') || 'OTHER';
    const rawDate = getTag('DTPOSTED') || '';
    const rawAmt = getTag('TRNAMT') || '0';
    const memo = getTag('MEMO');
    const name = getTag('NAME');
    const fitId = getTag('FITID') || undefined;

    // Normaliza data (YYYYMMDD ou YYYYMMDDHHMMSS)
    let formattedDate = getTodayDateString();
    if (rawDate.length >= 8) {
      const year = rawDate.slice(0, 4);
      const month = rawDate.slice(4, 6);
      const day = rawDate.slice(6, 8);
      formattedDate = `${year}-${month}-${day}`;
    }

    // Normaliza valor numérico
    const numericAmt = parseFloat(rawAmt.replace(',', '.'));
    if (isNaN(numericAmt)) continue;

    const isCredit = numericAmt > 0 || rawType.toUpperCase() === 'CREDIT';
    const absAmount = Math.abs(numericAmt);

    const rawTitle = name || memo || 'Transação Importada';
    const cleanTitle = cleanMerchantTitle(rawTitle);
    const importHash = fitId
      ? `fitid_${fitId}`
      : generateImportHash(formattedDate, absAmount, cleanTitle);

    transactions.push({
      id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      importHash,
      externalId: fitId,
      title: cleanTitle,
      amount: absAmount,
      date: formattedDate,
      classification: isCredit ? 'receita' : 'despesa_variavel',
      rawDescription: memo || name || undefined,
      bankReference: fitId,
    });
  }

  return transactions;
};

/**
 * Parser de arquivos CSV (Nubank, C6, Itaú, Inter, etc.)
 */
export const parseCSV = (content: string): ParsedBankTransaction[] => {
  const transactions: ParsedBankTransaction[] = [];
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  if (lines.length < 2) return [];

  // Detecta delimitador (vírgula ou ponto-e-vírgula)
  const headerLine = lines[0];
  const delimiter = headerLine.includes(';') ? ';' : ',';
  const headers = headerLine
    .split(delimiter)
    .map((h) => h.toLowerCase().replace(/["']/g, '').trim());

  // Mapeamento de colunas comuns
  const dateIdx = headers.findIndex((h) =>
    h.includes('data') || h.includes('date')
  );
  const titleIdx = headers.findIndex((h) =>
    h.includes('descri') ||
    h.includes('título') ||
    h.includes('title') ||
    h.includes('nome') ||
    h.includes('estabelecimento') ||
    h.includes('identificador')
  );
  const amountIdx = headers.findIndex((h) =>
    h.includes('valor') || h.includes('amount') || h.includes('quantia')
  );

  if (dateIdx === -1 || amountIdx === -1) {
    return [];
  }

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(delimiter).map((c) => c.replace(/["']/g, '').trim());
    if (cols.length <= Math.max(dateIdx, amountIdx)) continue;

    const rawDateStr = cols[dateIdx];
    const rawTitleStr = titleIdx !== -1 && cols[titleIdx] ? cols[titleIdx] : 'Transação CSV';
    const rawAmtStr = cols[amountIdx];

    // Data DD/MM/YYYY ou YYYY-MM-DD
    let formattedDate = '';
    if (rawDateStr.includes('/')) {
      const parts = rawDateStr.split('/');
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          formattedDate = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
        } else {
          formattedDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      }
    } else if (rawDateStr.includes('-')) {
      formattedDate = rawDateStr.split('T')[0];
    }

    if (!formattedDate || formattedDate.length !== 10) continue;

    // Normalização de moeda (ex: "-1.234,56" ou "-1234.56" ou "R$ 45,00")
    const cleanNumStr = rawAmtStr
      .replace(/[R$\s]/g, '')
      .replace(/\.(?=\d{3}(,|$))/g, '') // remove separador de milhar ponto
      .replace(',', '.');

    const numVal = parseFloat(cleanNumStr);
    if (isNaN(numVal)) continue;

    const isCredit = numVal > 0;
    const absAmount = Math.abs(numVal);
    const cleanTitle = cleanMerchantTitle(rawTitleStr);
    const importHash = generateImportHash(formattedDate, absAmount, cleanTitle);

    transactions.push({
      id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      importHash,
      title: cleanTitle,
      amount: absAmount,
      date: formattedDate,
      classification: isCredit ? 'receita' : 'despesa_variavel',
      rawDescription: rawTitleStr !== cleanTitle ? rawTitleStr : undefined,
    });
  }

  return transactions;
};

/** Saldo final do extrato OFX (`<LEDGERBAL><BALAMT>`), em centavos; null se não vier. */
export const parseOFXBalance = (content: string): number | null => {
  const block = /<LEDGERBAL>([\s\S]*?)(<\/LEDGERBAL>|$)/i.exec(content);
  const amt = block ? /<BALAMT>\s*([-+]?[\d.,]+)/i.exec(block[1]) : null;
  if (!amt) return null;
  const value = Number(amt[1].replace(',', '.'));
  return Number.isFinite(value) ? toCents(value) : null;
};
