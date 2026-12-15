import type { Transaction } from '../../types';
import type { ParsedBankTransaction } from '../../utils/bankStatementParser';
import { toCents } from '../../utils/currencyMath';
import { findMatches, MatchCandidate, MatchTarget } from '../matching/findMatches';

/**
 * Conciliação de extrato: compara as linhas do banco com os lançamentos da
 * conta no app. Casamento 1-para-1 pelo motor único (`findMatches`), sem exigir
 * texto parecido, porque o banco escreve o estabelecimento do jeito dele.
 */

export interface StatementLine extends MatchCandidate {
  id: string;
}

export type AppLine = MatchTarget;

export interface ReconcileResult {
  matched: { lineId: string; txId: string }[];
  /** No banco e não no app: são os que a importação grava. */
  missing: StatementLine[];
  /** No app, no período do extrato, sem par no banco (duplicado ou não compensado). */
  onlyInApp: AppLine[];
}

export function reconcileStatement(lines: StatementLine[], appLines: AppLine[]): ReconcileResult {
  if (lines.length === 0) return { matched: [], missing: [], onlyInApp: [] };

  // Todos os pares possíveis, do mais provável para o menos: cada lado é usado uma vez só
  const pairs: { lineId: string; txId: string; score: number }[] = [];
  for (const l of lines) {
    for (const m of findMatches(l, appLines, { ignoreText: true })) {
      pairs.push({ lineId: l.id, txId: m.id, score: m.score });
    }
  }
  pairs.sort((a, b) => b.score - a.score);

  const usedLines = new Set<string>();
  const usedTx = new Set<string>();
  const matched: ReconcileResult['matched'] = [];
  for (const p of pairs) {
    if (usedLines.has(p.lineId) || usedTx.has(p.txId)) continue;
    usedLines.add(p.lineId);
    usedTx.add(p.txId);
    matched.push({ lineId: p.lineId, txId: p.txId });
  }
  const order = new Map(lines.map((l, i) => [l.id, i]));
  matched.sort((a, b) => order.get(a.lineId)! - order.get(b.lineId)!);

  const dates = lines.map((l) => l.date.slice(0, 10)).sort();
  const from = dates[0];
  const to = dates[dates.length - 1];

  return {
    matched,
    missing: lines.filter((l) => !usedLines.has(l.id)),
    onlyInApp: appLines.filter((t) => {
      const d = t.date.slice(0, 10);
      return !usedTx.has(t.id) && d >= from && d <= to;
    }),
  };
}

/** Linhas do extrato no formato do motor de casamento. */
export function statementLinesFromParsed(items: ParsedBankTransaction[]): StatementLine[] {
  return items.map((it) => ({
    id: it.id,
    amountCents: toCents(Math.abs(it.amount)),
    date: it.date,
    direction: it.classification === 'receita' ? 'entrada' : 'saida',
    text: it.title,
    // Sem FITID (CSV), o hash de importação identifica a linha
    externalId: it.externalId ?? it.importHash,
  }));
}

/**
 * Lançamentos do app que mexem no saldo da conta, pelo lado do dinheiro:
 * transferência e pagamento de fatura viram entrada ou saída. Compras no
 * cartão e ajustes de saldo ficam de fora (o banco não os mostra).
 * Lançamentos que vieram de uma importação deste mesmo extrato entram também:
 * a importação não grava conta (extrato é histórico), mas a chave casa.
 */
export function appLinesForAccount(
  transactions: Transaction[],
  accountId: string,
  statement: StatementLine[] = [],
): AppLine[] {
  const statementKeys = new Set(statement.map((l) => l.externalId).filter(Boolean));
  const out: AppLine[] = [];
  for (const tx of transactions) {
    const key = tx.externalId ?? tx.importHash;
    if (tx.creditCardId && tx.classification !== 'pagamento_fatura') continue;
    if (tx.classification === 'ajuste_saldo') continue;
    let direction: 'entrada' | 'saida' | null = null;
    if (tx.classification === 'transferencia_interna') {
      if (tx.accountId === accountId) direction = 'saida';
      else if (tx.destinationAccountId === accountId) direction = 'entrada';
    } else if (tx.accountId === accountId) {
      direction = tx.classification === 'receita' ? 'entrada' : 'saida';
    }
    if (!direction && key && statementKeys.has(key) && !tx.accountId) {
      direction = tx.classification === 'receita' ? 'entrada' : 'saida';
    }
    if (!direction) continue;
    out.push({
      id: tx.id,
      amountCents: toCents(Math.abs(tx.amount)),
      date: tx.date.slice(0, 10),
      direction,
      text: tx.title,
      accountId,
      externalId: key,
    });
  }
  return out;
}
