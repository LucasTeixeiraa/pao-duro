import { isCreditMethodName } from '../../utils/billing';
import { SQLiteDatabase } from 'expo-sqlite';
import {
  CategoryExpense,
  MonthlyHistoryItem,
  PaymentMethodExpense,
  Transaction,
  TransactionClassification,
  TransferType,
} from '../../types';
import { checkTransactionEdit, SETTLED_LOCK_MESSAGE } from '../../domain/closures/editLock';
import {
  HouseFunding,
  houseWeightPct,
  isHouseFunding,
  resolveHouseFunding,
  resolveSyncedHouseAccount,
} from '../../domain/household';
import { roundTo2Decimals } from '../../utils/currencyMath';
import { normalizeText } from '../../utils/text';
import { isCoupleLinked } from '../coupleLink';
import { undoInvoicePaymentWithinTransaction } from '../invoicePaymentLedger';
import { ensureTransferCategory } from '../schema';
import { HouseholdRepository } from './HouseholdRepository';
import { TagRepository } from './TagRepository';

interface TransactionRow {
  id: string;
  title: string;
  description: string | null;
  amount: number;
  date: string;
  classification: string;
  category_id: string;
  category_name: string;
  category_icon: string;
  category_color: string;
  subcategory: string | null;
  payment_method_id: string | null;
  payment_method_name: string | null;
  credit_card_id: string | null;
  is_fixed: number;
  fixed_expense_id: string | null;
  import_hash?: string | null;
  external_id?: string | null;
  receipt_uri?: string | null;
  installment_group_id?: string | null;
  installment_number?: number | null;
  total_installments?: number | null;
  account_id?: string | null;
  destination_account_id?: string | null;
  savings_goal_id?: string | null;
  transfer_type?: string | null;
  is_shared?: number | null;
  paid_by?: string | null;
  custom_my_weight_pct?: number | null;
  custom_partner_weight_pct?: number | null;
  house_funding?: string | null;
  event_id?: string | null;
  settlement_id?: string | null;
  closure_id?: string | null;
  created_at: number;
}

interface MonthlySummaryRow {
  totalIncome: number;
  fixedExpense: number;
  variableExpense: number;
}

interface CategoryExpenseRow {
  name: string;
  color: string;
  icon: string;
  amount: number;
  budget_limit: number | null;
}

/**
 * O que soma em "minhas despesas". Fica de fora o gasto da casa que a outra pessoa pagou
 * com dinheiro já recebido (`isPaidWithReceivedMoney`): contaria duas vezes.
 */
const countsHere = (alias = ''): string =>
  `NOT (COALESCE(${alias}house_funding, '') = 'received' AND ${alias}paid_by = 'partner')`;

const normalizeDate = (d?: string): string => {
  if (!d) {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }
  const [datePart, timePart] = d.split('T');
  if (!timePart) return datePart;
  const hhmm = timePart.slice(0, 5);
  return /^\d{2}:\d{2}$/.test(hhmm) ? `${datePart}T${hhmm}` : datePart;
};

const toEndBound = (endDate: string): string =>
  endDate.includes('T') ? endDate : `${endDate}T23:59`;

const mapRowToTransaction = (r: TransactionRow): Transaction => ({
  id: r.id,
  title: r.title,
  description: r.description ?? undefined,
  amount: r.amount,
  date: r.date,
  classification: r.classification as TransactionClassification,
  categoryId: r.category_id,
  categoryName: r.category_name,
  categoryIcon: r.category_icon,
  categoryColor: r.category_color,
  subcategory: r.subcategory ?? undefined,
  paymentMethodId: r.payment_method_id ?? undefined,
  paymentMethodName: r.payment_method_name ?? undefined,
  creditCardId: r.credit_card_id ?? undefined,
  accountId: r.account_id ?? undefined,
  destinationAccountId: r.destination_account_id ?? undefined,
  savingsGoalId: r.savings_goal_id ?? undefined,
  transferType: (r.transfer_type as TransferType) ?? undefined,
  isShared: r.is_shared === 1,
  paidBy: (r.paid_by as 'me' | 'partner') ?? undefined,
  customMyWeightPct: r.custom_my_weight_pct ?? undefined,
  customPartnerWeightPct: r.custom_partner_weight_pct ?? undefined,
  houseFunding: isHouseFunding(r.house_funding) ? r.house_funding : undefined,
  eventId: r.event_id ?? undefined,
  settlementId: r.settlement_id ?? undefined,
  closureId: r.closure_id ?? undefined,
  isFixed: r.is_fixed === 1,
  fixedExpenseId: r.fixed_expense_id ?? undefined,
  importHash: r.import_hash ?? undefined,
  externalId: r.external_id ?? undefined,
  receiptUri: r.receipt_uri ?? undefined,
  installmentGroupId: r.installment_group_id ?? undefined,
  installmentNumber: r.installment_number ?? undefined,
  totalInstallments: r.total_installments ?? undefined,
  createdAt: r.created_at,
});

async function applyBalanceEffect(
  db: SQLiteDatabase,
  tx: {
    classification: string;
    amount: number;
    accountId?: string | null;
    destinationAccountId?: string | null;
    savingsGoalId?: string | null;
    transferType?: string | null;
    creditCardId?: string | null;
  }
): Promise<void> {
  // Ajuste de saldo: valor com sinal, só mexe na conta
  if (tx.classification === 'ajuste_saldo') {
    const signed = roundTo2Decimals(tx.amount);
    if (signed !== 0 && tx.accountId) {
      await db.runAsync(
        'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?',
        [signed, tx.accountId]
      );
    }
    return;
  }

  const amt = roundTo2Decimals(tx.amount);
  if (amt <= 0) return;

  if (tx.classification === 'receita') {
    if (tx.accountId) {
      await db.runAsync(
        'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?',
        [amt, tx.accountId]
      );
    }
  } else if (
    tx.classification === 'despesa_fixa' ||
    tx.classification === 'despesa_variavel'
  ) {
    if (!tx.creditCardId && tx.accountId) {
      await db.runAsync(
        'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?',
        [amt, tx.accountId]
      );
    }
  } else if (tx.classification === 'transferencia_interna') {
    const tType = tx.transferType || 'bank_to_bank';
    if (tType === 'bank_to_vault') {
      if (tx.accountId) {
        await db.runAsync(
          'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?',
          [amt, tx.accountId]
        );
      }
      if (tx.savingsGoalId) {
        await db.runAsync(
          'UPDATE savings_goals SET current_amount = ROUND(current_amount + ?, 2) WHERE id = ?',
          [amt, tx.savingsGoalId]
        );
      }
    } else if (tType === 'vault_to_bank') {
      if (tx.savingsGoalId) {
        await db.runAsync(
          'UPDATE savings_goals SET current_amount = ROUND(current_amount - ?, 2) WHERE id = ?',
          [amt, tx.savingsGoalId]
        );
      }
      const targetAcc = tx.destinationAccountId || tx.accountId;
      if (targetAcc) {
        await db.runAsync(
          'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?',
          [amt, targetAcc]
        );
      }
    } else {
      if (tx.accountId) {
        await db.runAsync(
          'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?',
          [amt, tx.accountId]
        );
      }
      if (tx.destinationAccountId) {
        await db.runAsync(
          'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?',
          [amt, tx.destinationAccountId]
        );
      }
    }
  }
}

async function revertBalanceEffect(
  db: SQLiteDatabase,
  tx: {
    classification: string;
    amount: number;
    accountId?: string | null;
    destinationAccountId?: string | null;
    savingsGoalId?: string | null;
    transferType?: string | null;
    creditCardId?: string | null;
  }
): Promise<void> {
  if (tx.classification === 'ajuste_saldo') {
    const signed = roundTo2Decimals(tx.amount);
    if (signed !== 0 && tx.accountId) {
      await db.runAsync(
        'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?',
        [signed, tx.accountId]
      );
    }
    return;
  }

  const amt = roundTo2Decimals(tx.amount);
  if (amt <= 0) return;

  if (tx.classification === 'receita') {
    if (tx.accountId) {
      await db.runAsync(
        'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?',
        [amt, tx.accountId]
      );
    }
  } else if (
    tx.classification === 'despesa_fixa' ||
    tx.classification === 'despesa_variavel'
  ) {
    if (!tx.creditCardId && tx.accountId) {
      await db.runAsync(
        'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?',
        [amt, tx.accountId]
      );
    }
  } else if (tx.classification === 'transferencia_interna') {
    const tType = tx.transferType || 'bank_to_bank';
    if (tType === 'bank_to_vault') {
      if (tx.accountId) {
        await db.runAsync(
          'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?',
          [amt, tx.accountId]
        );
      }
      if (tx.savingsGoalId) {
        await db.runAsync(
          'UPDATE savings_goals SET current_amount = ROUND(current_amount - ?, 2) WHERE id = ?',
          [amt, tx.savingsGoalId]
        );
      }
    } else if (tType === 'vault_to_bank') {
      if (tx.savingsGoalId) {
        await db.runAsync(
          'UPDATE savings_goals SET current_amount = ROUND(current_amount + ?, 2) WHERE id = ?',
          [amt, tx.savingsGoalId]
        );
      }
      const targetAcc = tx.destinationAccountId || tx.accountId;
      if (targetAcc) {
        await db.runAsync(
          'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?',
          [amt, targetAcc]
        );
      }
    } else {
      if (tx.accountId) {
        await db.runAsync(
          'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?',
          [amt, tx.accountId]
        );
      }
      if (tx.destinationAccountId) {
        await db.runAsync(
          'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?',
          [amt, tx.destinationAccountId]
        );
      }
    }
  }
}

type BalanceEffectInput = Parameters<typeof applyBalanceEffect>[1];

/** Mantém `is_completed` da caixinha coerente depois de qualquer movimentação. */
async function syncGoalCompletion(
  db: SQLiteDatabase,
  tx: BalanceEffectInput
): Promise<void> {
  if (tx.classification !== 'transferencia_interna' || !tx.savingsGoalId) return;
  await db.runAsync(
    `UPDATE savings_goals
     SET is_completed = CASE WHEN target_amount > 0 AND current_amount >= target_amount THEN 1 ELSE 0 END
     WHERE id = ?`,
    [tx.savingsGoalId]
  );
}

/** Aplica no saldo de contas/caixinhas o efeito de um lançamento. Chamar dentro de transação. */
async function applyTransactionBalance(
  db: SQLiteDatabase,
  tx: BalanceEffectInput
): Promise<void> {
  await applyBalanceEffect(db, tx);
  await syncGoalCompletion(db, tx);
}

/** Desfaz no saldo de contas/caixinhas o efeito de um lançamento. Chamar dentro de transação. */
async function revertTransactionBalance(
  db: SQLiteDatabase,
  tx: BalanceEffectInput
): Promise<void> {
  await revertBalanceEffect(db, tx);
  await syncGoalCompletion(db, tx);
}

/** Lançamento gerado por um acerto do casal (mensal antigo ou por lote confirmado). */
async function isSettlementTransfer(db: SQLiteDatabase, id: string): Promise<boolean> {
  const ref = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM couple_settlements WHERE settlement_transaction_id = ?
     UNION ALL
     SELECT id FROM closures WHERE transfer_transaction_id = ? AND status = 'confirmed'
     LIMIT 1`,
    [id, id]
  );
  return Boolean(ref);
}

export type TransactionInput = Omit<Transaction, 'id' | 'createdAt'> & {
  id?: string;
  createdAt?: number;
};

export interface TransactionWriteOptions {
  /**
   * Quando o lançamento não informa conta, usa a conta padrão da categoria
   * (vínculo categoria → conta). Padrão: true. Desligue para dados históricos
   * (importação de extrato), que não devem mexer no saldo atual.
   */
  resolveAccount?: boolean;
  /**
   * Acerto do casal: transferência com um lado só (o outro é o parceiro, fora
   * do app). Só `SharedExpenseRepository.settleMonth` usa.
   */
  coupleSettlement?: boolean;
  /**
   * Gasto que chegou do outro aparelho: a origem do dinheiro e a conta já vêm
   * resolvidas pelo merge e não são sugeridas de novo aqui.
   */
  fromPartner?: boolean;
}

/**
 * Aplica as regras de domínio antes de gravar um lançamento:
 * 1. Rateio só existe com conta compartilhada ativa (apps pareados).
 * 2. Percentuais do rateio sempre somam 100. Com uma renda só, o gasto em comum é da
 *    casa: não tem rateio nem acerto, e guarda de onde saiu o dinheiro.
 * 3. Transferência interna precisa de origem e destino válidos.
 * 4. Sem conta informada, vale a conta padrão da categoria.
 */
async function normalizeForWrite<T extends TransactionInput>(
  db: SQLiteDatabase,
  input: T,
  options: {
    resolveAccount: boolean;
    checkVaultFunds: boolean;
    coupleSettlement?: boolean;
    fromPartner?: boolean;
    /** Edição de um gasto que já era em comum: a origem do dinheiro gravada (null = dividido) */
    previousFunding?: HouseFunding | null;
  }
): Promise<T> {
  const tx: T = { ...input };
  const isTransfer = tx.classification === 'transferencia_interna';
  const isAdjustment = tx.classification === 'ajuste_saldo';

  // 0 — Tipo e valor válidos (a tela valida, mas o repositório é a última barreira)
  if (tx.classification === 'pagamento_fatura') {
    // Só nasce pelo pagamento da fatura na Carteira; para desfazer, exclua o lançamento
    throw new Error('Pagamento de fatura não pode ser editado nem repetido. Para desfazer, exclua o lançamento.');
  }
  if (!VALID_CLASSIFICATIONS.includes(tx.classification)) {
    throw new Error('Tipo de lançamento inválido.');
  }
  if (!Number.isFinite(tx.amount)) {
    throw new Error('Valor inválido.');
  }
  tx.amount = roundTo2Decimals(tx.amount);
  if (isAdjustment) {
    if (tx.amount === 0) throw new Error('O ajuste precisa mudar o saldo.');
    if (!tx.accountId) throw new Error('Informe a conta do ajuste.');
    tx.isShared = false;
    tx.creditCardId = undefined;
  } else if (!(tx.amount > 0)) {
    throw new Error('Informe um valor maior que zero.');
  }

  // 1 e 2 — Rateio
  let paidFromHouseAccount = false;
  if (tx.isShared && (isTransfer || isAdjustment || !(await isCoupleLinked(db)))) {
    tx.isShared = false;
  }
  if (tx.isShared) {
    const paidBy = tx.paidBy ?? 'me';
    tx.paidBy = paidBy;
    if (options.fromPartner) {
      tx.houseFunding = isHouseFunding(tx.houseFunding) ? tx.houseFunding : undefined;
    } else {
      const household = await HouseholdRepository.get(db);
      tx.houseFunding =
        resolveHouseFunding({
          household,
          paidBy,
          requested: tx.houseFunding,
          previous: options.previousFunding,
          hasOwnMoney: Boolean(tx.accountId || tx.creditCardId),
        }) ?? undefined;
      // Pago com a conta da casa por quem não tem a renda: o dinheiro sai do outro aparelho.
      // Na edição, só quando a origem mudou (a conta de um gasto antigo não é desfeita).
      paidFromHouseAccount =
        tx.houseFunding === 'house' &&
        options.previousFunding !== 'house' &&
        paidBy === 'me' &&
        household.earner === 'partner';
      if (paidFromHouseAccount) {
        tx.accountId = undefined;
        tx.creditCardId = undefined;
      }
    }
    if (tx.houseFunding) {
      tx.customMyWeightPct = houseWeightPct(tx.houseFunding, paidBy);
      tx.customPartnerWeightPct = 100 - tx.customMyWeightPct;
    } else if (tx.customMyWeightPct !== undefined && tx.customMyWeightPct !== null) {
      const mine = Math.max(0, Math.min(100, roundTo2Decimals(tx.customMyWeightPct)));
      tx.customMyWeightPct = mine;
      tx.customPartnerWeightPct = roundTo2Decimals(100 - mine);
    } else {
      // Sem percentual próprio: segue o peso do mês, ponderado pela renda
      tx.customMyWeightPct = undefined;
      tx.customPartnerWeightPct = undefined;
    }
  } else {
    tx.isShared = false;
    tx.paidBy = 'me';
    tx.customMyWeightPct = undefined;
    tx.customPartnerWeightPct = undefined;
    tx.houseFunding = undefined;
    tx.settlementId = undefined;
  }

  // 3 — Transferência interna
  if (isTransfer) {
    const type: TransferType = tx.transferType || 'bank_to_bank';
    if (type === 'bank_to_vault') {
      if (!tx.accountId || !tx.savingsGoalId) {
        throw new Error('Informe a conta de origem e a caixinha de destino.');
      }
    } else if (type === 'vault_to_bank') {
      if (!tx.savingsGoalId || !(tx.destinationAccountId || tx.accountId)) {
        throw new Error('Informe a caixinha de origem e a conta de destino.');
      }
      if (options.checkVaultFunds) {
        const goal = await db.getFirstAsync<{ current_amount: number }>(
          'SELECT current_amount FROM savings_goals WHERE id = ?',
          [tx.savingsGoalId]
        );
        if (!goal || roundTo2Decimals(goal.current_amount) < roundTo2Decimals(tx.amount)) {
          throw new Error('A caixinha não tem saldo suficiente para este resgate.');
        }
      }
    } else if (options.coupleSettlement) {
      // Um lado só: sai da minha conta (paguei) ou entra nela (recebi)
      if (Boolean(tx.accountId) === Boolean(tx.destinationAccountId)) {
        throw new Error('Informe a conta do acerto.');
      }
    } else {
      if (!tx.accountId || !tx.destinationAccountId) {
        throw new Error('Informe a conta de origem e a conta de destino.');
      }
      if (tx.accountId === tx.destinationAccountId) {
        throw new Error('A conta de origem e a de destino devem ser diferentes.');
      }
    }
    tx.transferType = type;
    tx.creditCardId = undefined;
    await ensureTransferCategory(db);
    return tx;
  }

  if (isAdjustment) return tx;

  // 4 — Conta padrão da categoria ou da forma de pagamento (compra no crédito e gasto pago pelo parceiro não mexem em conta)
  if (
    options.resolveAccount &&
    !tx.accountId &&
    !tx.creditCardId &&
    !paidFromHouseAccount &&
    tx.paidBy !== 'partner'
  ) {
    const category = await db.getFirstAsync<{ account_id: string | null }>(
      'SELECT account_id FROM categories WHERE id = ?',
      [tx.categoryId]
    );
    if (category?.account_id) {
      tx.accountId = category.account_id;
    } else if (tx.paymentMethodId && !isCreditMethodName(tx.paymentMethodName)) {
      // Sem conta na categoria: vale a conta padrão da forma de pagamento, se ativa
      const method = await db.getFirstAsync<{ account_id: string; name: string }>(
        `SELECT p.account_id, p.name FROM payment_methods p
         JOIN accounts a ON a.id = p.account_id AND a.is_active = 1
         WHERE p.id = ?`,
        [tx.paymentMethodId]
      );
      if (method && !isCreditMethodName(method.name)) tx.accountId = method.account_id;
    }
  }

  return tx;
}

const VALID_CLASSIFICATIONS: TransactionClassification[] = [
  'receita',
  'despesa_fixa',
  'despesa_variavel',
  'transferencia_interna',
  'ajuste_saldo',
];

/**
 * SQLite não tem "sem acento" e o LOWER dele só conhece ASCII: esta expressão
 * normaliza a coluna (minúsculas e sem acentos do português) para a busca.
 */
const ACCENT_MAP: [string, string][] = [
  ['á', 'a'], ['à', 'a'], ['â', 'a'], ['ã', 'a'], ['ä', 'a'],
  ['Á', 'a'], ['À', 'a'], ['Â', 'a'], ['Ã', 'a'], ['Ä', 'a'],
  ['é', 'e'], ['è', 'e'], ['ê', 'e'], ['ë', 'e'], ['É', 'e'], ['È', 'e'], ['Ê', 'e'], ['Ë', 'e'],
  ['í', 'i'], ['ì', 'i'], ['î', 'i'], ['ï', 'i'], ['Í', 'i'], ['Ì', 'i'], ['Î', 'i'], ['Ï', 'i'],
  ['ó', 'o'], ['ò', 'o'], ['ô', 'o'], ['õ', 'o'], ['ö', 'o'],
  ['Ó', 'o'], ['Ò', 'o'], ['Ô', 'o'], ['Õ', 'o'], ['Ö', 'o'],
  ['ú', 'u'], ['ù', 'u'], ['û', 'u'], ['ü', 'u'], ['Ú', 'u'], ['Ù', 'u'], ['Û', 'u'], ['Ü', 'u'],
  ['ç', 'c'], ['Ç', 'c'], ['ñ', 'n'], ['Ñ', 'n'],
];

const normalizedColumn = (column: string): string =>
  ACCENT_MAP.reduce(
    (expr, [from, to]) => `REPLACE(${expr}, '${from}', '${to}')`,
    `LOWER(COALESCE(${column}, ''))`
  );

const SEARCHABLE_COLUMNS = ['title', 'description', 'category_name', 'subcategory', 'payment_method_name'];

/** Escapa os curingas do LIKE (% e _) para que sejam buscados literalmente. */
const escapeLike = (value: string): string => value.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Monta o filtro da busca do Extrato: texto sem acento/maiúsculas em título,
 * descrição, categoria, subcategoria e forma de pagamento; valor ("45,90",
 * "45.9" ou "45") e data no formato brasileiro ("15/11" ou "15/11/2026").
 */
export function buildSearchCondition(rawQuery: string): { sql: string; params: (string | number)[] } | null {
  const query = rawQuery.trim();
  if (!query) return null;

  const parts: string[] = [];
  const params: (string | number)[] = [];

  const like = `%${escapeLike(normalizeText(query))}%`;
  for (const column of SEARCHABLE_COLUMNS) {
    parts.push(`${normalizedColumn(column)} LIKE ? ESCAPE '\\'`);
    params.push(like);
  }

  // Valor: "1.234,56", "45,9", "45.90" ou "45"
  const money = query.replace(/^r\$\s*/i, '');
  if (/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(money)) {
    const hasComma = money.includes(',');
    // "1.234" é mil duzentos e trinta e quatro (ponto de milhar), "45.9" é decimal
    const thousandsOnly = !hasComma && /^\d{1,3}(\.\d{3})+$/.test(money);
    const numeric = Number(
      hasComma || thousandsOnly ? money.replace(/\./g, '').replace(',', '.') : money
    );
    const hasCents = hasComma ? /,\d{1,2}$/.test(money) : !thousandsOnly && /\.\d{1,2}$/.test(money);
    if (Number.isFinite(numeric)) {
      if (hasCents) {
        parts.push('ABS(ABS(amount) - ?) < 0.005');
        params.push(numeric);
      } else {
        // Valor inteiro: casa com qualquer centavo (45 → 45,00 a 45,99)
        parts.push('(ABS(amount) >= ? AND ABS(amount) < ?)');
        params.push(numeric, numeric + 1);
      }
    }
  }

  // Data: "15/11" ou "15/11/2026" (ou "15/11/26")
  const dateMatch = query.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
  if (dateMatch) {
    const day = dateMatch[1].padStart(2, '0');
    const month = dateMatch[2].padStart(2, '0');
    const year = dateMatch[3] ? (dateMatch[3].length === 2 ? `20${dateMatch[3]}` : dateMatch[3]) : null;
    if (year) {
      parts.push('date LIKE ?');
      params.push(`${year}-${month}-${day}%`);
    } else {
      parts.push('substr(date, 6, 5) = ?');
      params.push(`${month}-${day}`);
    }
  } else if (/^\d{4}-\d{2}(-\d{2})?$/.test(query)) {
    parts.push('date LIKE ?');
    params.push(`${query}%`);
  }

  return { sql: `(${parts.join(' OR ')})`, params };
}

const monthShortLabels = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export const TransactionRepository = {
  async getByMonth(
    db: SQLiteDatabase,
    monthKey: string
  ): Promise<Transaction[]> {
    const rows = await db.getAllAsync<TransactionRow>(
      `SELECT * FROM transactions
       WHERE substr(date, 1, 7) = ?
       ORDER BY date DESC, created_at DESC
       LIMIT 2000`,
      [monthKey]
    );

    return rows.map(mapRowToTransaction);
  },

  /** Despesas divididas ainda fora de qualquer acerto do casal (todas as datas, mais antigas antes). Gasto da casa não entra. */
  async getOpenShared(db: SQLiteDatabase): Promise<Transaction[]> {
    const rows = await db.getAllAsync<TransactionRow>(
      `SELECT * FROM transactions
       WHERE is_shared = 1 AND house_funding IS NULL AND (settlement_id IS NULL OR settlement_id = '')
       ORDER BY date ASC, created_at ASC`
    );
    return rows.map(mapRowToTransaction);
  },

  /**
   * Modelos para o atalho do Lançar: o último lançamento (despesa ou receita) e os
   * mais repetidos desde `sinceDate` (mesmo título, categoria, subcategoria,
   * forma de pagamento e valor, ao menos 2 vezes). Parcelas e rateios ficam de fora.
   */
  async getLaunchTemplates(
    db: SQLiteDatabase,
    sinceDate: string,
    limit = 4
  ): Promise<{ last: Transaction | null; frequent: Transaction[] }> {
    // Gastos do casal entram com o rateio original (só os que eu paguei; os do
    // parceiro chegam pela sincronização). Acertos do casal nunca são atalho.
    const base = `classification IN ('despesa_variavel','despesa_fixa','receita')
      AND installment_group_id IS NULL AND COALESCE(paid_by, 'me') = 'me'
      AND id NOT IN (SELECT settlement_transaction_id FROM couple_settlements
                     WHERE settlement_transaction_id IS NOT NULL)`;
    const lastRow = await db.getFirstAsync<TransactionRow>(
      // "Último" = o último CRIADO (um lançamento retroativo também conta)
      `SELECT * FROM transactions WHERE ${base} ORDER BY created_at DESC LIMIT 1`
    );
    const rows = await db.getAllAsync<TransactionRow>(
      `SELECT t.* FROM transactions t
       JOIN (
         SELECT MAX(id) AS id, COUNT(*) AS uses, MAX(date) AS last_date
         FROM transactions
         WHERE ${base} AND date >= ?
         GROUP BY lower(title), category_id, COALESCE(subcategory, ''),
                  COALESCE(payment_method_name, ''), amount, COALESCE(is_shared, 0)
         HAVING COUNT(*) >= 2
       ) f ON f.id = t.id
       ORDER BY f.uses DESC, f.last_date DESC
       LIMIT ?`,
      [sinceDate, limit]
    );
    return { last: lastRow ? mapRowToTransaction(lastRow) : null, frequent: rows.map(mapRowToTransaction) };
  },

  async getAll(
    db: SQLiteDatabase,
    limit?: number,
    offset?: number
  ): Promise<Transaction[]> {
    if (limit !== undefined && offset !== undefined) {
      const rows = await db.getAllAsync<TransactionRow>(
        'SELECT * FROM transactions ORDER BY date DESC, created_at DESC LIMIT ? OFFSET ?',
        [limit, offset]
      );
      return rows.map(mapRowToTransaction);
    }

    if (limit !== undefined) {
      const rows = await db.getAllAsync<TransactionRow>(
        'SELECT * FROM transactions ORDER BY date DESC, created_at DESC LIMIT ?',
        [limit]
      );
      return rows.map(mapRowToTransaction);
    }

    const rows = await db.getAllAsync<TransactionRow>(
      'SELECT * FROM transactions ORDER BY date DESC, created_at DESC LIMIT 10000'
    );
    return rows.map(mapRowToTransaction);
  },

  /** Categoria, subcategoria e data dos lançamentos desde `since` (YYYY-MM-DD), para achar as mais usadas. */
  async listCategoryUsage(
    db: SQLiteDatabase,
    since: string
  ): Promise<{ categoryId: string; subcategory: string | null; date: string }[]> {
    return db.getAllAsync(
      'SELECT category_id AS categoryId, subcategory, date FROM transactions WHERE date >= ?',
      [since]
    );
  },

  async getById(db: SQLiteDatabase, id: string): Promise<Transaction | null> {
    const row = await db.getFirstAsync<TransactionRow>(
      'SELECT * FROM transactions WHERE id = ?',
      [id]
    );
    if (!row) return null;
    return mapRowToTransaction(row);
  },

  async getByRange(
    db: SQLiteDatabase,
    startDate: string,
    endDate: string,
    limit?: number
  ): Promise<Transaction[]> {
    const endBound = toEndBound(endDate);
    if (limit !== undefined) {
      const rows = await db.getAllAsync<TransactionRow>(
        `SELECT * FROM transactions
         WHERE date >= ? AND date <= ?
         ORDER BY date DESC, created_at DESC
         LIMIT ?`,
        [startDate, endBound, limit]
      );
      return rows.map(mapRowToTransaction);
    }

    const rows = await db.getAllAsync<TransactionRow>(
      `SELECT * FROM transactions
       WHERE date >= ? AND date <= ?
       ORDER BY date DESC, created_at DESC`,
      [startDate, endBound]
    );
    return rows.map(mapRowToTransaction);
  },

  async getPaginated(
    db: SQLiteDatabase,
    options: {
      limit?: number;
      offset?: number;
      monthKey?: string;
      startDate?: string;
      endDate?: string;
      classification?: TransactionClassification;
      categoryId?: string;
      accountId?: string;
      onlyShared?: boolean;
      searchQuery?: string;
    }
  ): Promise<{
    data: Transaction[];
    items: Transaction[];
    totalCount: number;
    hasMore: boolean;
    /** Somas de todo o filtro (não só da página): entradas e saídas */
    incomeTotal: number;
    expenseTotal: number;
  }> {
    const limit = options.limit ?? 50;
    const offset = options.offset ?? 0;

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (options.monthKey) {
      conditions.push('substr(date, 1, 7) = ?');
      params.push(options.monthKey);
    } else if (options.startDate && options.endDate) {
      conditions.push('date >= ? AND date <= ?');
      params.push(options.startDate, toEndBound(options.endDate));
    }

    if (options.classification) {
      conditions.push('classification = ?');
      params.push(options.classification);
    }

    if (options.categoryId) {
      conditions.push('category_id = ?');
      params.push(options.categoryId);
    }

    if (options.accountId) {
      conditions.push('(account_id = ? OR destination_account_id = ?)');
      params.push(options.accountId, options.accountId);
    }

    if (options.onlyShared) {
      conditions.push('is_shared = 1');
    }

    const search = buildSearchCondition(options.searchQuery ?? '');
    if (search) {
      conditions.push(search.sql);
      params.push(...search.params);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRow = await db.getFirstAsync<{ total: number; income: number; expense: number }>(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN classification = 'receita' THEN amount ELSE 0 END), 0) AS income,
              COALESCE(SUM(CASE WHEN classification IN ('despesa_fixa', 'despesa_variavel') THEN amount ELSE 0 END), 0) AS expense
       FROM transactions ${whereClause}`,
      params
    );
    const totalCount = countRow?.total ?? 0;

    const rows = await db.getAllAsync<TransactionRow>(
      `SELECT * FROM transactions ${whereClause}
       ORDER BY date DESC, created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const items = rows.map(mapRowToTransaction);
    return {
      data: items,
      items,
      totalCount,
      hasMore: offset + items.length < totalCount,
      incomeTotal: roundTo2Decimals(countRow?.income ?? 0),
      expenseTotal: roundTo2Decimals(countRow?.expense ?? 0),
    };
  },

  /**
   * Keyset Pagination O(1) aproveitando diretamente o índice idx_tx_timeline (date DESC, created_at DESC).
   * Garante tempos de resposta consistentes (< 0.5ms) independente do tamanho da base.
   */
  async getCursorPaginated(
    db: SQLiteDatabase,
    options: {
      limit?: number;
      cursorDate?: string;
      cursorCreatedAt?: number;
      startDate?: string;
      endDate?: string;
      classification?: TransactionClassification;
      categoryId?: string;
      searchQuery?: string;
    }
  ): Promise<{
    items: Transaction[];
    nextCursorDate: string | null;
    nextCursorCreatedAt: number | null;
    hasMore: boolean;
  }> {
    const limit = options.limit ?? 50;
    const conditions: string[] = [];
    const params: (string | number)[] = [];

    // Keyset pagination condition: aproveita o índice idx_tx_timeline (date DESC, created_at DESC)
    if (options.cursorDate && options.cursorCreatedAt !== undefined) {
      conditions.push('(date < ? OR (date = ? AND created_at < ?))');
      params.push(options.cursorDate, options.cursorDate, options.cursorCreatedAt);
    }

    if (options.startDate && options.endDate) {
      conditions.push('date >= ? AND date <= ?');
      params.push(options.startDate, toEndBound(options.endDate));
    }

    if (options.classification) {
      conditions.push('classification = ?');
      params.push(options.classification);
    }

    if (options.categoryId) {
      conditions.push('category_id = ?');
      params.push(options.categoryId);
    }

    const search = buildSearchCondition(options.searchQuery ?? '');
    if (search) {
      conditions.push(search.sql);
      params.push(...search.params);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Busca limit + 1 para determinar hasMore em O(1) sem necessidade de COUNT(*)
    const rows = await db.getAllAsync<TransactionRow>(
      `SELECT * FROM transactions ${whereClause}
       ORDER BY date DESC, created_at DESC
       LIMIT ?`,
      [...params, limit + 1]
    );

    const hasMore = rows.length > limit;
    const slicedRows = hasMore ? rows.slice(0, limit) : rows;
    const items = slicedRows.map(mapRowToTransaction);
    const lastItem = items.length > 0 ? items[items.length - 1] : null;

    return {
      items,
      nextCursorDate: hasMore && lastItem ? lastItem.date : null,
      nextCursorCreatedAt: hasMore && lastItem ? lastItem.createdAt : null,
      hasMore,
    };
  },

  async getSummaryByRange(
    db: SQLiteDatabase,
    startDate: string,
    endDate: string
  ): Promise<{
    totalIncome: number;
    fixedExpense: number;
    variableExpense: number;
    totalExpense: number;
    netBalance: number;
  }> {
    const row = await db.getFirstAsync<MonthlySummaryRow>(
      `SELECT
         COALESCE(SUM(CASE WHEN classification = 'receita' THEN amount ELSE 0 END), 0) AS totalIncome,
         COALESCE(SUM(CASE WHEN classification = 'despesa_fixa' THEN amount ELSE 0 END), 0) AS fixedExpense,
         COALESCE(SUM(CASE WHEN classification = 'despesa_variavel' THEN amount ELSE 0 END), 0) AS variableExpense
       FROM transactions
       WHERE date >= ? AND date <= ? AND ${countsHere()}`,
      [startDate, toEndBound(endDate)]
    );

    const totalIncome = row?.totalIncome ?? 0;
    const fixedExpense = row?.fixedExpense ?? 0;
    const variableExpense = row?.variableExpense ?? 0;
    const totalExpense = fixedExpense + variableExpense;
    const netBalance = totalIncome - totalExpense;

    return {
      totalIncome,
      fixedExpense,
      variableExpense,
      totalExpense,
      netBalance,
    };
  },

  async getCategoryExpensesByRange(
    db: SQLiteDatabase,
    startDate: string,
    endDate: string
  ): Promise<CategoryExpense[]> {
    const rows = await db.getAllAsync<CategoryExpenseRow>(
      `SELECT
         t.category_name AS name,
         t.category_color AS color,
         t.category_icon AS icon,
         COALESCE(SUM(t.amount), 0) AS amount,
         MAX(c.budget_limit) AS budget_limit
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.date >= ? AND t.date <= ? AND ${countsHere('t.')} AND t.classification IN ('despesa_fixa', 'despesa_variavel')
       GROUP BY t.category_name, t.category_color, t.category_icon
       ORDER BY amount DESC`,
      [startDate, toEndBound(endDate)]
    );

    const totalExpense = rows.reduce((acc, r) => acc + r.amount, 0);

    return rows.map((r) => {
      const percentage = totalExpense > 0 ? (r.amount / totalExpense) * 100 : 0;
      const budgetLimit = r.budget_limit !== null ? r.budget_limit : undefined;
      const budgetUsagePercent =
        budgetLimit && budgetLimit > 0
          ? (r.amount / budgetLimit) * 100
          : undefined;

      return {
        name: r.name,
        amount: r.amount,
        color: r.color || '#6366F1',
        icon: r.icon || 'receipt',
        percentage,
        legendFontColor: '#A1A1AA',
        legendFontSize: 12,
        budgetLimit,
        budgetUsagePercent,
      };
    });
  },

  async getExpensesByPaymentMethodRange(
    db: SQLiteDatabase,
    startDate: string,
    endDate: string
  ): Promise<PaymentMethodExpense[]> {
    interface PaymentRow {
      name: string;
      amount: number;
      count: number;
    }

    const rows = await db.getAllAsync<PaymentRow>(
      `SELECT
         COALESCE(payment_method_name, 'Outros') AS name,
         COALESCE(SUM(amount), 0) AS amount,
         COUNT(*) AS count
       FROM transactions
       WHERE date >= ? AND date <= ? AND ${countsHere()} AND classification IN ('despesa_fixa', 'despesa_variavel')
       GROUP BY COALESCE(payment_method_name, 'Outros')
       ORDER BY amount DESC`,
      [startDate, toEndBound(endDate)]
    );

    const total = rows.reduce((acc, r) => acc + r.amount, 0);

    return rows.map((r) => ({
      name: r.name,
      amount: r.amount,
      percentage: total > 0 ? (r.amount / total) * 100 : 0,
      transactionCount: r.count,
    }));
  },

  async getMonthlyHistoryByRange(
    db: SQLiteDatabase,
    startDate: string,
    endDate: string
  ): Promise<MonthlyHistoryItem[]> {
    interface HistoryRow {
      month_key: string;
      income: number;
      expense: number;
    }

    const rows = await db.getAllAsync<HistoryRow>(
      `SELECT
         substr(date, 1, 7) AS month_key,
         COALESCE(SUM(CASE WHEN classification = 'receita' THEN amount ELSE 0 END), 0) AS income,
         COALESCE(SUM(CASE WHEN classification IN ('despesa_fixa', 'despesa_variavel') THEN amount ELSE 0 END), 0) AS expense
       FROM transactions
       WHERE date >= ? AND date <= ? AND ${countsHere()}
       GROUP BY substr(date, 1, 7)
       ORDER BY month_key ASC`,
      [startDate, toEndBound(endDate)]
    );

    const rowMap = new Map<string, { income: number; expense: number }>();
    for (const r of rows) {
      rowMap.set(r.month_key, { income: r.income, expense: r.expense });
    }

    if (startDate.startsWith('1970')) {
      const keys = rows.slice(-12).map((r) => r.month_key);
      if (keys.length === 0) return [];
      return keys.map((key) => {
        const monthNum = parseInt(key.split('-')[1], 10);
        const label = monthShortLabels[monthNum - 1] || key;
        const data = rowMap.get(key) || { income: 0, expense: 0 };
        return {
          monthKey: key,
          monthLabel: label,
          income: data.income,
          expense: data.expense,
          net: data.income - data.expense,
        };
      });
    }

    const [sy, sm] = startDate.slice(0, 7).split('-').map(Number);
    const [ey, em] = endDate.slice(0, 7).split('-').map(Number);
    const keys: string[] = [];
    let cy = sy;
    let cm = sm;
    while (cy < ey || (cy === ey && cm <= em)) {
      keys.push(`${cy}-${String(cm).padStart(2, '0')}`);
      cm++;
      if (cm > 12) {
        cm = 1;
        cy++;
      }
      if (keys.length >= 12) break;
    }

    return keys.map((key) => {
      const monthNum = parseInt(key.split('-')[1], 10);
      const label = monthShortLabels[monthNum - 1] || key;
      const data = rowMap.get(key) || { income: 0, expense: 0 };
      return {
        monthKey: key,
        monthLabel: label,
        income: data.income,
        expense: data.expense,
        net: data.income - data.expense,
      };
    });
  },

  async getMonthlySummary(
    db: SQLiteDatabase,
    monthKey: string
  ): Promise<{
    totalIncome: number;
    fixedExpense: number;
    variableExpense: number;
    totalExpense: number;
    netBalance: number;
  }> {
    const row = await db.getFirstAsync<MonthlySummaryRow>(
      `SELECT
         COALESCE(SUM(CASE WHEN classification = 'receita' THEN amount ELSE 0 END), 0) AS totalIncome,
         COALESCE(SUM(CASE WHEN classification = 'despesa_fixa' THEN amount ELSE 0 END), 0) AS fixedExpense,
         COALESCE(SUM(CASE WHEN classification = 'despesa_variavel' THEN amount ELSE 0 END), 0) AS variableExpense
       FROM transactions
       WHERE substr(date, 1, 7) = ? AND ${countsHere()}`,
      [monthKey]
    );

    const totalIncome = row?.totalIncome ?? 0;
    const fixedExpense = row?.fixedExpense ?? 0;
    const variableExpense = row?.variableExpense ?? 0;
    const totalExpense = fixedExpense + variableExpense;
    const netBalance = totalIncome - totalExpense;

    return {
      totalIncome,
      fixedExpense,
      variableExpense,
      totalExpense,
      netBalance,
    };
  },

  async getCategoryExpensesByMonth(
    db: SQLiteDatabase,
    monthKey: string
  ): Promise<CategoryExpense[]> {
    const rows = await db.getAllAsync<CategoryExpenseRow>(
      `SELECT
         t.category_name AS name,
         t.category_color AS color,
         t.category_icon AS icon,
         COALESCE(SUM(t.amount), 0) AS amount,
         MAX(c.budget_limit) AS budget_limit
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       WHERE substr(t.date, 1, 7) = ? AND ${countsHere('t.')} AND t.classification IN ('despesa_fixa', 'despesa_variavel')
       GROUP BY t.category_name, t.category_color, t.category_icon
       ORDER BY amount DESC`,
      [monthKey]
    );

    const totalExpense = rows.reduce((acc, r) => acc + r.amount, 0);

    return rows.map((r) => {
      const percentage = totalExpense > 0 ? (r.amount / totalExpense) * 100 : 0;
      const budgetLimit = r.budget_limit !== null ? r.budget_limit : undefined;
      const budgetUsagePercent =
        budgetLimit && budgetLimit > 0
          ? (r.amount / budgetLimit) * 100
          : undefined;

      return {
        name: r.name,
        amount: r.amount,
        color: r.color || '#6366F1',
        icon: r.icon || 'receipt',
        percentage,
        legendFontColor: '#A1A1AA',
        legendFontSize: 12,
        budgetLimit,
        budgetUsagePercent,
      };
    });
  },

  async getMonthlyHistory(
    db: SQLiteDatabase,
    referenceMonthKey: string,
    monthsCount: number = 6
  ): Promise<MonthlyHistoryItem[]> {
    const parts = referenceMonthKey.split('-');
    let currentYear = parseInt(parts[0], 10);
    let currentMonth = parseInt(parts[1], 10);

    if (isNaN(currentYear) || isNaN(currentMonth)) {
      const now = new Date();
      currentYear = now.getFullYear();
      currentMonth = now.getMonth() + 1;
    }

    const keys: string[] = [];
    for (let i = 0; i < monthsCount; i++) {
      const formattedMonth = String(currentMonth).padStart(2, '0');
      keys.unshift(`${currentYear}-${formattedMonth}`);
      currentMonth--;
      if (currentMonth < 1) {
        currentMonth = 12;
        currentYear--;
      }
    }

    const startMonth = keys[0];
    const endMonth = keys[keys.length - 1];

    interface HistoryRow {
      month_key: string;
      income: number;
      expense: number;
    }

    const rows = await db.getAllAsync<HistoryRow>(
      `SELECT
         substr(date, 1, 7) AS month_key,
         COALESCE(SUM(CASE WHEN classification = 'receita' THEN amount ELSE 0 END), 0) AS income,
         COALESCE(SUM(CASE WHEN classification IN ('despesa_fixa', 'despesa_variavel') THEN amount ELSE 0 END), 0) AS expense
       FROM transactions
       WHERE substr(date, 1, 7) >= ? AND substr(date, 1, 7) <= ? AND ${countsHere()}
       GROUP BY substr(date, 1, 7)
       ORDER BY month_key ASC`,
      [startMonth, endMonth]
    );

    const rowMap = new Map<string, { income: number; expense: number }>();
    for (const r of rows) {
      rowMap.set(r.month_key, { income: r.income, expense: r.expense });
    }

    return keys.map((key) => {
      const monthNum = parseInt(key.split('-')[1], 10);
      const label = monthShortLabels[monthNum - 1] || key;
      const data = rowMap.get(key) || { income: 0, expense: 0 };
      return {
        monthKey: key,
        monthLabel: label,
        income: data.income,
        expense: data.expense,
        net: data.income - data.expense,
      };
    });
  },

  async getExpensesByPaymentMethod(
    db: SQLiteDatabase,
    monthKey: string
  ): Promise<PaymentMethodExpense[]> {
    interface PaymentRow {
      name: string;
      amount: number;
      count: number;
    }

    const rows = await db.getAllAsync<PaymentRow>(
      `SELECT
         COALESCE(payment_method_name, 'Outros') AS name,
         COALESCE(SUM(amount), 0) AS amount,
         COUNT(*) AS count
       FROM transactions
       WHERE substr(date, 1, 7) = ? AND ${countsHere()} AND classification IN ('despesa_fixa', 'despesa_variavel')
       GROUP BY COALESCE(payment_method_name, 'Outros')
       ORDER BY amount DESC`,
      [monthKey]
    );

    const total = rows.reduce((acc, r) => acc + r.amount, 0);

    return rows.map((r) => ({
      name: r.name,
      amount: r.amount,
      percentage: total > 0 ? (r.amount / total) * 100 : 0,
      transactionCount: r.count,
    }));
  },

  /** Caminho único de criação de lançamentos (receita, despesa e transferência interna). */
  async insert(
    db: SQLiteDatabase,
    tx: TransactionInput,
    options: TransactionWriteOptions = {}
  ): Promise<Transaction> {
    const holder: { current: Transaction | null } = { current: null };
    await db.withTransactionAsync(async () => {
      holder.current = await TransactionRepository.insertWithinTransaction(db, tx, options);
    });
    const created = holder.current;
    if (!created) {
      throw new Error('Não foi possível salvar o lançamento.');
    }

    if (created.tags && created.tags.length > 0) {
      await TagRepository.setTagsForTransaction(db, created.id, created.tags);
    }

    return created;
  },

  /**
   * Igual a `insert`, mas sem abrir transação: use quando já estiver dentro de
   * `withTransactionAsync` (o SQLite não aceita transações aninhadas). Não grava tags.
   */
  async insertWithinTransaction(
    db: SQLiteDatabase,
    rawTx: TransactionInput,
    options: TransactionWriteOptions = {}
  ): Promise<Transaction> {
    const tx = await normalizeForWrite(db, rawTx, {
      resolveAccount: options.resolveAccount ?? true,
      checkVaultFunds: true,
      coupleSettlement: options.coupleSettlement,
      fromPartner: options.fromPartner,
    });
    const id =
      tx.id || `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = tx.createdAt ?? Date.now();
    const date = normalizeDate(tx.date);

    const newTx: Transaction = {
      id,
      title: tx.title,
      description: tx.description,
      amount: tx.amount,
      date,
      classification: tx.classification,
      categoryId: tx.categoryId,
      categoryName: tx.categoryName,
      categoryIcon: tx.categoryIcon,
      categoryColor: tx.categoryColor,
      subcategory: tx.subcategory,
      paymentMethodId: tx.paymentMethodId,
      paymentMethodName: tx.paymentMethodName,
      creditCardId: tx.creditCardId,
      accountId: tx.accountId,
      destinationAccountId: tx.destinationAccountId,
      savingsGoalId: tx.savingsGoalId,
      transferType: tx.transferType,
      isShared: tx.isShared ?? false,
      paidBy: tx.paidBy,
      customMyWeightPct: tx.customMyWeightPct,
      customPartnerWeightPct: tx.customPartnerWeightPct,
      houseFunding: tx.houseFunding,
      eventId: tx.eventId,
      settlementId: tx.settlementId,
      isFixed: tx.isFixed ?? false,
      fixedExpenseId: tx.fixedExpenseId,
      importHash: tx.importHash,
      externalId: tx.externalId,
      receiptUri: tx.receiptUri,
      installmentGroupId: tx.installmentGroupId,
      installmentNumber: tx.installmentNumber,
      totalInstallments: tx.totalInstallments,
      tags: tx.tags,
      createdAt,
    };

    await db.runAsync(
      `INSERT INTO transactions (
        id, title, description, amount, date, classification, category_id,
        category_name, category_icon, category_color, subcategory, payment_method_id,
        payment_method_name, credit_card_id, is_fixed, fixed_expense_id, import_hash, external_id,
        receipt_uri, installment_group_id, installment_number, total_installments,
        account_id, destination_account_id, savings_goal_id, transfer_type,
        is_shared, paid_by, custom_my_weight_pct, custom_partner_weight_pct, house_funding, event_id, settlement_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newTx.id,
        newTx.title,
        newTx.description ?? null,
        newTx.amount,
        newTx.date,
        newTx.classification,
        newTx.categoryId,
        newTx.categoryName,
        newTx.categoryIcon,
        newTx.categoryColor,
        newTx.subcategory ?? null,
        newTx.paymentMethodId ?? null,
        newTx.paymentMethodName ?? null,
        newTx.creditCardId ?? null,
        newTx.isFixed ? 1 : 0,
        newTx.fixedExpenseId ?? null,
        newTx.importHash ?? null,
        newTx.externalId ?? null,
        newTx.receiptUri ?? null,
        newTx.installmentGroupId ?? null,
        newTx.installmentNumber ?? null,
        newTx.totalInstallments ?? null,
        newTx.accountId ?? null,
        newTx.destinationAccountId ?? null,
        newTx.savingsGoalId ?? null,
        newTx.transferType ?? null,
        newTx.isShared ? 1 : 0,
        newTx.paidBy ?? 'me',
        newTx.customMyWeightPct ?? null,
        newTx.customPartnerWeightPct ?? null,
        newTx.houseFunding ?? null,
        newTx.eventId ?? null,
        newTx.settlementId ?? null,
        newTx.createdAt,
      ]
    );

    await applyTransactionBalance(db, newTx);

    return newTx;
  },

  async insertInstallmentsBatch(
    db: SQLiteDatabase,
    items: TransactionInput[]
  ): Promise<Transaction[]> {
    if (items.length === 0) return [];

    const created: Transaction[] = [];
    const baseTime = Date.now();

    await db.withTransactionAsync(async () => {
      const stmt = await db.prepareAsync(
        `INSERT INTO transactions (
          id, title, description, amount, date, classification, category_id,
          category_name, category_icon, category_color, subcategory, payment_method_id,
          payment_method_name, credit_card_id, is_fixed, fixed_expense_id, import_hash, external_id,
          receipt_uri, installment_group_id, installment_number, total_installments,
          account_id, destination_account_id, savings_goal_id, transfer_type,
          is_shared, paid_by, custom_my_weight_pct, custom_partner_weight_pct, house_funding, event_id, settlement_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      try {
        for (let i = 0; i < items.length; i++) {
          const tx = await normalizeForWrite(db, items[i], {
            resolveAccount: true,
            checkVaultFunds: true,
          });
          const id =
            tx.id ||
            `tx-${baseTime}-${i}-${Math.random().toString(36).slice(2, 6)}`;
          const createdAt = tx.createdAt ?? baseTime + i;
          const date = normalizeDate(tx.date);

          const record: Transaction = {
            id,
            title: tx.title,
            description: tx.description,
            amount: tx.amount,
            date,
            classification: tx.classification,
            categoryId: tx.categoryId,
            categoryName: tx.categoryName,
            categoryIcon: tx.categoryIcon,
            categoryColor: tx.categoryColor,
            subcategory: tx.subcategory,
            paymentMethodId: tx.paymentMethodId,
            paymentMethodName: tx.paymentMethodName,
            creditCardId: tx.creditCardId,
            accountId: tx.accountId,
            destinationAccountId: tx.destinationAccountId,
            savingsGoalId: tx.savingsGoalId,
            transferType: tx.transferType,
            isShared: tx.isShared ?? false,
            paidBy: tx.paidBy,
            customMyWeightPct: tx.customMyWeightPct,
            customPartnerWeightPct: tx.customPartnerWeightPct,
            houseFunding: tx.houseFunding,
            eventId: tx.eventId,
            settlementId: tx.settlementId,
            isFixed: tx.isFixed ?? false,
            fixedExpenseId: tx.fixedExpenseId,
            importHash: tx.importHash,
            externalId: tx.externalId,
            receiptUri: tx.receiptUri,
            installmentGroupId: tx.installmentGroupId,
            installmentNumber: tx.installmentNumber,
            totalInstallments: tx.totalInstallments,
            tags: tx.tags,
            createdAt,
          };

          await stmt.executeAsync([
            record.id,
            record.title,
            record.description ?? null,
            record.amount,
            record.date,
            record.classification,
            record.categoryId,
            record.categoryName,
            record.categoryIcon,
            record.categoryColor,
            record.subcategory ?? null,
            record.paymentMethodId ?? null,
            record.paymentMethodName ?? null,
            record.creditCardId ?? null,
            record.isFixed ? 1 : 0,
            record.fixedExpenseId ?? null,
            record.importHash ?? null,
            record.externalId ?? null,
            record.receiptUri ?? null,
            record.installmentGroupId ?? null,
            record.installmentNumber ?? null,
            record.totalInstallments ?? null,
            record.accountId ?? null,
            record.destinationAccountId ?? null,
            record.savingsGoalId ?? null,
            record.transferType ?? null,
            record.isShared ? 1 : 0,
            record.paidBy ?? 'me',
            record.customMyWeightPct ?? null,
            record.customPartnerWeightPct ?? null,
            record.houseFunding ?? null,
            record.eventId ?? null,
            record.settlementId ?? null,
            record.createdAt,
          ]);

          await applyTransactionBalance(db, record);
          created.push(record);
        }
      } finally {
        await stmt.finalizeAsync();
      }
    });

    for (const item of created) {
      if (item.tags && item.tags.length > 0) {
        await TagRepository.setTagsForTransaction(db, item.id, item.tags);
      }
    }

    return created;
  },

  /** Edita um lançamento e devolve como ele ficou gravado (após as regras de domínio). */
  async update(db: SQLiteDatabase, rawTx: Transaction): Promise<Transaction> {
    if (await isSettlementTransfer(db, rawTx.id)) {
      throw new Error('O acerto do casal não pode ser editado. Para refazê-lo, desfaça o acerto em A Dois.');
    }
    const current = await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [rawTx.id]);
    const original = current ? mapRowToTransaction(current) : null;
    // Item de acerto do casal: só o cosmético muda (descrição, categoria/subcategoria)
    if (original?.settlementId) {
      const lock = checkTransactionEdit(original, { ...rawTx, date: normalizeDate(rawTx.date) });
      if (!lock.allowed) throw new Error(SETTLED_LOCK_MESSAGE);
    }
    // Na edição a conta nunca é trocada sozinha: vale o que a tela enviou
    const tx = await normalizeForWrite(db, rawTx, {
      resolveAccount: false,
      checkVaultFunds: false,
      previousFunding: original?.isShared ? (original.houseFunding ?? null) : undefined,
    });
    // Vínculos com lotes vêm do banco, nunca da tela (estado da tela pode estar velho)
    tx.closureId = original?.closureId;
    if (original?.settlementId) {
      tx.isShared = original.isShared;
      tx.paidBy = original.paidBy;
      tx.customMyWeightPct = original.customMyWeightPct;
      tx.customPartnerWeightPct = original.customPartnerWeightPct;
      tx.houseFunding = original.houseFunding;
      tx.settlementId = original.settlementId;
    } else if (original) {
      tx.settlementId = undefined;
    }
    const date = normalizeDate(tx.date);

    await db.withTransactionAsync(async () => {
      const oldRow = await db.getFirstAsync<TransactionRow>(
        'SELECT * FROM transactions WHERE id = ?',
        [tx.id]
      );

      if (oldRow?.classification === 'pagamento_fatura') {
        throw new Error('Pagamento de fatura não pode ser editado. Para desfazer, exclua o lançamento.');
      }

      if (oldRow) {
        await revertTransactionBalance(db, {
          classification: oldRow.classification,
          amount: oldRow.amount,
          accountId: oldRow.account_id,
          destinationAccountId: oldRow.destination_account_id,
          savingsGoalId: oldRow.savings_goal_id,
          transferType: oldRow.transfer_type,
          creditCardId: oldRow.credit_card_id,
        });
      }

      // Resgate editado não pode deixar a caixinha negativa (o efeito antigo já foi desfeito)
      if (tx.classification === 'transferencia_interna' && tx.transferType === 'vault_to_bank' && tx.savingsGoalId) {
        const goal = await db.getFirstAsync<{ current_amount: number }>(
          'SELECT current_amount FROM savings_goals WHERE id = ?',
          [tx.savingsGoalId]
        );
        if (!goal || roundTo2Decimals(goal.current_amount) < roundTo2Decimals(tx.amount)) {
          throw new Error('A caixinha não tem saldo suficiente para este resgate.');
        }
      }

      await db.runAsync(
        `UPDATE transactions
         SET title = ?, description = ?, amount = ?, date = ?, classification = ?,
             category_id = ?, category_name = ?, category_icon = ?, category_color = ?,
             subcategory = ?, payment_method_id = ?, payment_method_name = ?,
             credit_card_id = ?, is_fixed = ?, fixed_expense_id = ?, import_hash = ?, external_id = ?,
             receipt_uri = ?, installment_group_id = ?, installment_number = ?, total_installments = ?,
             account_id = ?, destination_account_id = ?, savings_goal_id = ?, transfer_type = ?,
             is_shared = ?, paid_by = ?, custom_my_weight_pct = ?, custom_partner_weight_pct = ?, house_funding = ?, event_id = ?, settlement_id = ?
         WHERE id = ?`,
        [
          tx.title,
          tx.description ?? null,
          tx.amount,
          date,
          tx.classification,
          tx.categoryId,
          tx.categoryName,
          tx.categoryIcon,
          tx.categoryColor,
          tx.subcategory ?? null,
          tx.paymentMethodId ?? null,
          tx.paymentMethodName ?? null,
          tx.creditCardId ?? null,
          tx.isFixed ? 1 : 0,
          tx.fixedExpenseId ?? null,
          tx.importHash ?? null,
          tx.externalId ?? null,
          tx.receiptUri ?? null,
          tx.installmentGroupId ?? null,
          tx.installmentNumber ?? null,
          tx.totalInstallments ?? null,
          tx.accountId ?? null,
          tx.destinationAccountId ?? null,
          tx.savingsGoalId ?? null,
          tx.transferType ?? null,
          tx.isShared ? 1 : 0,
          tx.paidBy ?? 'me',
          tx.customMyWeightPct ?? null,
          tx.customPartnerWeightPct ?? null,
          tx.houseFunding ?? null,
          tx.eventId ?? null,
          tx.settlementId ?? null,
          tx.id,
        ]
      );

      await applyTransactionBalance(db, tx);
    });

    if (tx.tags !== undefined) {
      await TagRepository.setTagsForTransaction(db, tx.id, tx.tags);
    }

    return { ...tx, date };
  },

  async getAllImportHashes(db: SQLiteDatabase): Promise<Set<string>> {
    const rows = await db.getAllAsync<{ import_hash: string }>(
      'SELECT import_hash FROM transactions WHERE import_hash IS NOT NULL'
    );
    return new Set(rows.map((r) => r.import_hash));
  },

  async delete(db: SQLiteDatabase, id: string): Promise<void> {
    if (await isSettlementTransfer(db, id)) {
      throw new Error('Este lançamento é um acerto do casal. Para desfazê-lo, desfaça o acerto em A Dois.');
    }
    await db.withTransactionAsync(async () => {
      await TransactionRepository.deleteWithinTransaction(db, id);
    });
  },

  /** Igual a `delete`, mas sem abrir transação: use dentro de `withTransactionAsync`. */
  async deleteWithinTransaction(db: SQLiteDatabase, id: string): Promise<void> {
    const oldRow = await db.getFirstAsync<TransactionRow>(
      'SELECT * FROM transactions WHERE id = ?',
      [id]
    );

    if (oldRow?.settlement_id) {
      throw new Error(SETTLED_LOCK_MESSAGE);
    }

    if (oldRow?.classification === 'pagamento_fatura') {
      // Excluir o lançamento do pagamento desfaz o pagamento (conta e fatura)
      await undoInvoicePaymentWithinTransaction(db, oldRow);
    } else if (oldRow) {
      await revertTransactionBalance(db, {
        classification: oldRow.classification,
        amount: oldRow.amount,
        accountId: oldRow.account_id,
        destinationAccountId: oldRow.destination_account_id,
        savingsGoalId: oldRow.savings_goal_id,
        transferType: oldRow.transfer_type,
        creditCardId: oldRow.credit_card_id,
      });
    }

    await db.runAsync('DELETE FROM transaction_tags WHERE transaction_id = ?', [id]);
    await db.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
  },

  /**
   * Sync do casal: aplica a versão mais nova de um gasto em comum que veio do outro
   * aparelho. Use dentro de `withTransactionAsync`. Respeita a trava do acerto
   * (`checkTransactionEdit`): item travado devolve 'locked' e nada muda.
   * O saldo segue o próprio lançamento local (estorna e reaplica); se ele passa a
   * ser pago pela outra pessoa, sai da conta/cartão deste aparelho. Gasto da casa pago
   * com a conta da casa segue `resolveSyncedHouseAccount`.
   */
  async applyPartnerEditWithinTransaction(
    db: SQLiteDatabase,
    id: string,
    incoming: {
      title: string;
      amount: number;
      date: string;
      classification: TransactionClassification;
      subcategory?: string;
      paidBy: 'me' | 'partner';
      customMyWeightPct?: number | null;
      /** undefined = pacote antigo, sem o campo: a origem gravada aqui continua */
      houseFunding?: HouseFunding | null;
      updatedAt: number;
    }
  ): Promise<'applied' | 'locked' | 'missing'> {
    const oldRow = await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [id]);
    if (!oldRow) return 'missing';
    const original = mapRowToTransaction(oldRow);

    const amount = roundTo2Decimals(incoming.amount);
    if (!(amount > 0)) throw new Error('Valor inválido recebido no sync do casal.');
    const date = normalizeDate(incoming.date);
    const leavesMyAccount = incoming.paidBy === 'partner';
    const funding = incoming.houseFunding === undefined ? original.houseFunding : (incoming.houseFunding ?? undefined);
    let accountId = leavesMyAccount ? undefined : original.accountId;
    let creditCardId = leavesMyAccount ? undefined : original.creditCardId;
    if (funding) {
      const changed = funding !== original.houseFunding || incoming.paidBy !== (original.paidBy ?? 'me');
      const household = await HouseholdRepository.get(db);
      accountId =
        resolveSyncedHouseAccount({
          household,
          paidBy: incoming.paidBy,
          funding,
          changed,
          current: original.accountId,
        }) ?? undefined;
      // Passou a sair da conta da casa: também deixa a fatura do cartão deste aparelho
      if (changed && funding === 'house' && household.earner === 'partner') creditCardId = undefined;
    }
    const mine = funding
      ? houseWeightPct(funding, incoming.paidBy)
      : incoming.customMyWeightPct === undefined || incoming.customMyWeightPct === null
        ? null
        : Math.max(0, Math.min(100, roundTo2Decimals(incoming.customMyWeightPct)));
    const next: Transaction = {
      ...original,
      title: incoming.title,
      amount,
      date,
      classification: incoming.classification,
      subcategory: incoming.subcategory,
      paidBy: incoming.paidBy,
      customMyWeightPct: mine ?? undefined,
      customPartnerWeightPct: mine === null ? undefined : roundTo2Decimals(100 - mine),
      houseFunding: funding,
      accountId,
      creditCardId,
      paymentMethodId: leavesMyAccount ? undefined : original.paymentMethodId,
      paymentMethodName: leavesMyAccount ? undefined : original.paymentMethodName,
    };
    if (original.settlementId && !checkTransactionEdit(original, next).allowed) return 'locked';

    await revertTransactionBalance(db, {
      classification: oldRow.classification,
      amount: oldRow.amount,
      accountId: oldRow.account_id,
      destinationAccountId: oldRow.destination_account_id,
      savingsGoalId: oldRow.savings_goal_id,
      transferType: oldRow.transfer_type,
      creditCardId: oldRow.credit_card_id,
    });
    await db.runAsync(
      `UPDATE transactions
       SET title = ?, amount = ?, date = ?, classification = ?, subcategory = ?, paid_by = ?,
           custom_my_weight_pct = ?, custom_partner_weight_pct = ?, house_funding = ?, account_id = ?, credit_card_id = ?,
           payment_method_id = ?, payment_method_name = ?, updated_at = ?
       WHERE id = ?`,
      [
        next.title,
        next.amount,
        next.date,
        next.classification,
        next.subcategory ?? null,
        next.paidBy ?? 'me',
        next.customMyWeightPct ?? null,
        next.customPartnerWeightPct ?? null,
        next.houseFunding ?? null,
        next.accountId ?? null,
        next.creditCardId ?? null,
        next.paymentMethodId ?? null,
        next.paymentMethodName ?? null,
        incoming.updatedAt,
        id,
      ]
    );
    await applyTransactionBalance(db, next);
    return 'applied';
  },

  async deleteInstallmentGroup(
    db: SQLiteDatabase,
    groupId: string
  ): Promise<void> {
    await db.withTransactionAsync(async () => {
      const rows = await db.getAllAsync<TransactionRow>(
        'SELECT * FROM transactions WHERE installment_group_id = ?',
        [groupId]
      );
      if (rows.some((r) => r.settlement_id)) {
        throw new Error(SETTLED_LOCK_MESSAGE);
      }

      for (const oldRow of rows) {
        await revertTransactionBalance(db, {
          classification: oldRow.classification,
          amount: oldRow.amount,
          accountId: oldRow.account_id,
          destinationAccountId: oldRow.destination_account_id,
          savingsGoalId: oldRow.savings_goal_id,
          transferType: oldRow.transfer_type,
          creditCardId: oldRow.credit_card_id,
        });
      }

      await db.runAsync(
        `DELETE FROM transaction_tags
         WHERE transaction_id IN (SELECT id FROM transactions WHERE installment_group_id = ?)`,
        [groupId]
      );
      await db.runAsync(
        'DELETE FROM transactions WHERE installment_group_id = ?',
        [groupId]
      );
    });
  },

  async getAvailableMonths(db: SQLiteDatabase): Promise<string[]> {
    const rows = await db.getAllAsync<{ month_key: string }>(
      `SELECT DISTINCT substr(date, 1, 7) as month_key
       FROM transactions
       WHERE length(date) >= 7
       ORDER BY month_key DESC`
    );

    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const set = new Set<string>();
    set.add(currentMonthKey);
    for (const r of rows) {
      if (r.month_key && r.month_key.length === 7) {
        set.add(r.month_key);
      }
    }

    return Array.from(set).sort().reverse();
  },

  async bulkInsert(
    db: SQLiteDatabase,
    transactions: Transaction[]
  ): Promise<void> {
    if (transactions.length === 0) return;

    await db.withTransactionAsync(async () => {
      const stmt = await db.prepareAsync(
        `INSERT OR REPLACE INTO transactions (
          id, title, description, amount, date, classification, category_id,
          category_name, category_icon, category_color, subcategory, payment_method_id,
          payment_method_name, credit_card_id, is_fixed, fixed_expense_id, import_hash, external_id,
          receipt_uri, installment_group_id, installment_number, total_installments,
          account_id, destination_account_id, savings_goal_id, transfer_type,
          is_shared, paid_by, house_funding, event_id, settlement_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      try {
        for (const tx of transactions) {
          const date = normalizeDate(tx.date);
          await stmt.executeAsync([
            tx.id,
            tx.title,
            tx.description ?? null,
            tx.amount,
            date,
            tx.classification,
            tx.categoryId,
            tx.categoryName,
            tx.categoryIcon,
            tx.categoryColor,
            tx.subcategory ?? null,
            tx.paymentMethodId ?? null,
            tx.paymentMethodName ?? null,
            tx.creditCardId ?? null,
            tx.isFixed ? 1 : 0,
            tx.fixedExpenseId ?? null,
            tx.importHash ?? null,
            tx.externalId ?? null,
            tx.receiptUri ?? null,
            tx.installmentGroupId ?? null,
            tx.installmentNumber ?? null,
            tx.totalInstallments ?? null,
            tx.accountId ?? null,
            tx.destinationAccountId ?? null,
            tx.savingsGoalId ?? null,
            tx.transferType ?? null,
            tx.isShared ? 1 : 0,
            tx.paidBy ?? 'me',
            tx.houseFunding ?? null,
            tx.eventId ?? null,
            tx.settlementId ?? null,
            tx.createdAt,
          ]);
        }
      } finally {
        await stmt.finalizeAsync();
      }
    });
  },
};
