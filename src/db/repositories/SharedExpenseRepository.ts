import { SQLiteDatabase } from 'expo-sqlite';
import {
  CoupleSettlement,
  SharedExpenseSummary,
  Transaction,
  TransactionClassification,
  TransferType,
} from '../../types';
import {
  calculateFairShareAndSettlement,
  calculateProportionalWeights,
  roundTo2Decimals,
  toCents,
  fromCents,
} from '../../utils/currencyMath';
import { getPartnerName } from '../coupleLink';
import { formatMonthShortBR } from '../../utils/formatters';
import { ensureTransferCategory, TRANSFER_CATEGORY_ID } from '../schema';
import { ClosureRepository } from './ClosureRepository';
import { TransactionRepository } from './TransactionRepository';

interface SettlementCategory {
  id: string;
  name: string;
  icon: string;
  color: string;
}

/**
 * O acerto do casal só devolve dinheiro que já foi contado como gasto (a cota de
 * cada um entra nos gastos pelo rateio). Por isso é uma transferência neutra, na
 * categoria técnica de transferências: nunca soma em despesa nem em receita.
 */
async function getSettlementCategory(db: SQLiteDatabase): Promise<SettlementCategory> {
  await ensureTransferCategory(db);
  const cat = await db.getFirstAsync<SettlementCategory>(
    'SELECT id, name, icon, color FROM categories WHERE id = ?',
    [TRANSFER_CATEGORY_ID]
  );
  if (!cat) throw new Error('Categoria de transferência não encontrada.');
  return cat;
}

interface CoupleSettlementRow {
  id: string;
  month_key: string;
  my_calculated_income: number;
  my_override_income: number | null;
  partner_income: number;
  my_weight_pct: number;
  partner_weight_pct: number;
  is_manual_weight: number;
  my_paid_total: number;
  partner_paid_total: number;
  net_receiver: string | null;
  net_settlement_amount: number;
  status: string;
  settlement_transaction_id: string | null;
  settled_at: number | null;
  updated_at: number;
}

interface SharedTxRow {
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
  account_id: string | null;
  destination_account_id: string | null;
  savings_goal_id: string | null;
  transfer_type: string | null;
  is_shared: number | null;
  paid_by: string | null;
  custom_my_weight_pct?: number | null;
  custom_partner_weight_pct?: number | null;
  settlement_id: string | null;
  is_fixed: number;
  fixed_expense_id: string | null;
  import_hash?: string | null;
  receipt_uri?: string | null;
  installment_group_id?: string | null;
  installment_number?: number | null;
  total_installments?: number | null;
  created_at: number;
}

const mapRowToSettlement = (r: CoupleSettlementRow): CoupleSettlement => ({
  id: r.id,
  monthKey: r.month_key,
  myCalculatedIncome: r.my_calculated_income,
  myOverrideIncome: r.my_override_income ?? undefined,
  partnerIncome: r.partner_income,
  myWeightPct: r.my_weight_pct,
  partnerWeightPct: r.partner_weight_pct,
  isManualWeight: r.is_manual_weight === 1,
  myPaidTotal: r.my_paid_total,
  partnerPaidTotal: r.partner_paid_total,
  netReceiver: (r.net_receiver as 'me' | 'partner' | 'none') || 'none',
  netSettlementAmount: r.net_settlement_amount,
  status: (r.status as 'open' | 'settled') || 'open',
  settlementTransactionId: r.settlement_transaction_id ?? undefined,
  settledAt: r.settled_at ?? undefined,
  updatedAt: r.updated_at,
});

const mapRowToSharedTx = (r: SharedTxRow): Transaction => ({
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
  paidBy: (r.paid_by as 'me' | 'partner') ?? 'me',
  customMyWeightPct: r.custom_my_weight_pct ?? undefined,
  customPartnerWeightPct: r.custom_partner_weight_pct ?? undefined,
  settlementId: r.settlement_id ?? undefined,
  isFixed: r.is_fixed === 1,
  fixedExpenseId: r.fixed_expense_id ?? undefined,
  importHash: r.import_hash ?? undefined,
  receiptUri: r.receipt_uri ?? undefined,
  installmentGroupId: r.installment_group_id ?? undefined,
  installmentNumber: r.installment_number ?? undefined,
  totalInstallments: r.total_installments ?? undefined,
  createdAt: r.created_at,
});

export const SharedExpenseRepository = {
  /**
   * Calcula a renda efetiva do usuário no mês:
   * Soma receitas do mês cuja categoria tenha include_in_couple_income = 1.
   * Exclui automaticamente cat-reembolsos e transferências internas.
   */
  async calculateEffectiveIncome(
    db: SQLiteDatabase,
    monthKey: string
  ): Promise<number> {
    const row = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(t.amount), 0) AS total
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE substr(t.date, 1, 7) = ?
         AND t.classification = 'receita'
         AND c.include_in_couple_income = 1`,
      [monthKey]
    );
    return roundTo2Decimals(row?.total ?? 0);
  },

  /**
   * Gastos divididos do mês, os que entram no acerto. Gasto da casa (uma renda só) não entra.
   */
  async getSharedTransactionsByMonth(
    db: SQLiteDatabase,
    monthKey: string
  ): Promise<Transaction[]> {
    const rows = await db.getAllAsync<SharedTxRow>(
      `SELECT * FROM transactions
       WHERE substr(date, 1, 7) = ? AND is_shared = 1 AND house_funding IS NULL
       ORDER BY date DESC, created_at DESC`,
      [monthKey]
    );
    return rows.map(mapRowToSharedTx);
  },

  /**
   * Obtém ou sincroniza o fechamento do casal para o mês fornecido.
   */
  async getSettlementByMonth(
    db: SQLiteDatabase,
    monthKey: string
  ): Promise<CoupleSettlement> {
    const existing = await db.getFirstAsync<CoupleSettlementRow>(
      'SELECT * FROM couple_settlements WHERE month_key = ?',
      [monthKey]
    );

    // Se já estiver quitado/fechado, apenas retorna o snapshot consolidado
    if (existing && existing.status === 'settled') {
      return mapRowToSettlement(existing);
    }

    // Calcula a renda base atual do usuário no mês
    const myCalculatedIncome = await this.calculateEffectiveIncome(db, monthKey);

    // Soma os gastos em comum desembolsados por cada um
    const spentRow = await db.getFirstAsync<{
      my_paid: number;
      partner_paid: number;
    }>(
      `SELECT
         COALESCE(SUM(CASE WHEN paid_by = 'partner' THEN amount ELSE 0 END), 0) AS partner_paid,
         COALESCE(SUM(CASE WHEN paid_by != 'partner' THEN amount ELSE 0 END), 0) AS my_paid
       FROM transactions
       WHERE substr(date, 1, 7) = ? AND is_shared = 1 AND house_funding IS NULL`,
      [monthKey]
    );

    const myPaid = roundTo2Decimals(spentRow?.my_paid ?? 0);
    const partnerPaid = roundTo2Decimals(spentRow?.partner_paid ?? 0);

    if (existing) {
      const myEffectiveIncome =
        existing.my_override_income !== null &&
        existing.my_override_income !== undefined
          ? existing.my_override_income
          : myCalculatedIncome;

      let myWeightPct = existing.my_weight_pct;
      let partnerWeightPct = existing.partner_weight_pct;

      if (!existing.is_manual_weight) {
        const weights = calculateProportionalWeights(
          myEffectiveIncome,
          existing.partner_income
        );
        myWeightPct = weights.myWeightPct;
        partnerWeightPct = weights.partnerWeightPct;
      }

      const fairShare = calculateFairShareAndSettlement(
        myPaid,
        partnerPaid,
        myWeightPct
      );

      const now = Date.now();
      await db.runAsync(
        `UPDATE couple_settlements
         SET my_calculated_income = ?,
             my_paid_total = ?,
             partner_paid_total = ?,
             my_weight_pct = ?,
             partner_weight_pct = ?,
             net_receiver = ?,
             net_settlement_amount = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          myCalculatedIncome,
          myPaid,
          partnerPaid,
          myWeightPct,
          partnerWeightPct,
          fairShare.netReceiver,
          fairShare.netAmount,
          now,
          existing.id,
        ]
      );

      return {
        ...mapRowToSettlement(existing),
        myCalculatedIncome,
        myPaidTotal: myPaid,
        partnerPaidTotal: partnerPaid,
        myWeightPct,
        partnerWeightPct,
        netReceiver: fairShare.netReceiver,
        netSettlementAmount: fairShare.netAmount,
        updatedAt: now,
      };
    }

    // Busca renda da parceira cadastrada em mês anterior para preenchimento inteligente
    const prevRow = await db.getFirstAsync<{ partner_income: number }>(
      'SELECT partner_income FROM couple_settlements WHERE month_key < ? ORDER BY month_key DESC LIMIT 1',
      [monthKey]
    );
    const partnerIncome = roundTo2Decimals(prevRow?.partner_income ?? 0);

    const weights = calculateProportionalWeights(
      myCalculatedIncome,
      partnerIncome
    );
    const fairShare = calculateFairShareAndSettlement(
      myPaid,
      partnerPaid,
      weights.myWeightPct
    );

    const id = `settlement-${monthKey}`;
    const now = Date.now();

    // Duas telas podem abrir o mesmo mês novo ao mesmo tempo: a segunda aproveita a linha da primeira
    await db.runAsync(
      `INSERT INTO couple_settlements (
        id, month_key, my_calculated_income, my_override_income, partner_income,
        my_weight_pct, partner_weight_pct, is_manual_weight, my_paid_total,
        partner_paid_total, net_receiver, net_settlement_amount, status,
        settlement_transaction_id, settled_at, updated_at
      ) VALUES (?, ?, ?, NULL, ?, ?, ?, 0, ?, ?, ?, ?, 'open', NULL, NULL, ?)
      ON CONFLICT DO NOTHING`,
      [
        id,
        monthKey,
        myCalculatedIncome,
        partnerIncome,
        weights.myWeightPct,
        weights.partnerWeightPct,
        myPaid,
        partnerPaid,
        fairShare.netReceiver,
        fairShare.netAmount,
        now,
      ]
    );

    return {
      id,
      monthKey,
      myCalculatedIncome,
      myOverrideIncome: undefined,
      partnerIncome,
      myWeightPct: weights.myWeightPct,
      partnerWeightPct: weights.partnerWeightPct,
      isManualWeight: false,
      myPaidTotal: myPaid,
      partnerPaidTotal: partnerPaid,
      netReceiver: fairShare.netReceiver,
      netSettlementAmount: fairShare.netAmount,
      status: 'open',
      settlementTransactionId: undefined,
      settledAt: undefined,
      updatedAt: now,
    };
  },

  /**
   * Percentuais sugeridos para um novo lançamento rateado no mês:
   * ponderados pela renda de cada pessoa (ou o peso manual do mês, se definido).
   * A tela pré-preenche com estes valores e o usuário pode editar por lançamento.
   */
  async getSplitDefaults(
    db: SQLiteDatabase,
    monthKey: string
  ): Promise<{
    myWeightPct: number;
    partnerWeightPct: number;
    myIncome: number;
    partnerIncome: number;
    isManualWeight: boolean;
  }> {
    const settlement = await this.getSettlementByMonth(db, monthKey);
    return {
      myWeightPct: settlement.myWeightPct,
      partnerWeightPct: settlement.partnerWeightPct,
      myIncome: settlement.myOverrideIncome ?? settlement.myCalculatedIncome,
      partnerIncome: settlement.partnerIncome,
      isManualWeight: settlement.isManualWeight,
    };
  },

  /**
   * Atualiza as rendas ou percentuais do casal e recalcula a partilha.
   */
  async updateSettlementWeights(
    db: SQLiteDatabase,
    monthKey: string,
    params: {
      myOverrideIncome?: number | null;
      partnerIncome?: number;
      myWeightPct?: number;
      partnerWeightPct?: number;
      isManualWeight?: boolean;
    }
  ): Promise<CoupleSettlement> {
    const current = await this.getSettlementByMonth(db, monthKey);
    if (current.status === 'settled') {
      throw new Error('Não é possível alterar pesos de um mês já liquidado. Reabra o mês primeiro.');
    }

    const myOverrideIncome =
      params.myOverrideIncome !== undefined
        ? params.myOverrideIncome
        : (current.myOverrideIncome ?? null);

    const partnerIncome =
      params.partnerIncome !== undefined
        ? roundTo2Decimals(params.partnerIncome)
        : current.partnerIncome;

    const effectiveMyIncome =
      myOverrideIncome !== null && myOverrideIncome !== undefined
        ? myOverrideIncome
        : current.myCalculatedIncome;

    let myWeightPct = current.myWeightPct;
    let partnerWeightPct = current.partnerWeightPct;
    let isManualWeight = current.isManualWeight;

    if (params.myWeightPct !== undefined) {
      myWeightPct = Math.max(0, Math.min(100, roundTo2Decimals(params.myWeightPct)));
      partnerWeightPct = roundTo2Decimals(100 - myWeightPct);
      isManualWeight = true;
    } else if (params.partnerWeightPct !== undefined) {
      partnerWeightPct = Math.max(0, Math.min(100, roundTo2Decimals(params.partnerWeightPct)));
      myWeightPct = roundTo2Decimals(100 - partnerWeightPct);
      isManualWeight = true;
    } else if (params.isManualWeight === false) {
      const weights = calculateProportionalWeights(effectiveMyIncome, partnerIncome);
      myWeightPct = weights.myWeightPct;
      partnerWeightPct = weights.partnerWeightPct;
      isManualWeight = false;
    } else if (!isManualWeight) {
      const weights = calculateProportionalWeights(effectiveMyIncome, partnerIncome);
      myWeightPct = weights.myWeightPct;
      partnerWeightPct = weights.partnerWeightPct;
    }

    const fairShare = calculateFairShareAndSettlement(
      current.myPaidTotal,
      current.partnerPaidTotal,
      myWeightPct
    );

    const now = Date.now();
    await db.runAsync(
      `UPDATE couple_settlements
       SET my_override_income = ?,
           partner_income = ?,
           my_weight_pct = ?,
           partner_weight_pct = ?,
           is_manual_weight = ?,
           net_receiver = ?,
           net_settlement_amount = ?,
           updated_at = ?
       WHERE month_key = ?`,
      [
        myOverrideIncome,
        partnerIncome,
        myWeightPct,
        partnerWeightPct,
        isManualWeight ? 1 : 0,
        fairShare.netReceiver,
        fairShare.netAmount,
        now,
        monthKey,
      ]
    );

    return {
      ...current,
      myOverrideIncome: myOverrideIncome ?? undefined,
      partnerIncome,
      myWeightPct,
      partnerWeightPct,
      isManualWeight,
      netReceiver: fairShare.netReceiver,
      netSettlementAmount: fairShare.netAmount,
      updatedAt: now,
    };
  },

  /**
   * Retorna o resumo completo de gastos em comum do mês.
   */
  async getSharedSummary(
    db: SQLiteDatabase,
    monthKey: string
  ): Promise<SharedExpenseSummary> {
    const settlement = await this.getSettlementByMonth(db, monthKey);
    const sharedTransactions = await this.getSharedTransactionsByMonth(
      db,
      monthKey
    );

    let totalSharedCents = 0;
    let myPaidCents = 0;
    let partnerPaidCents = 0;
    let myFairShareCents = 0;

    for (const tx of sharedTransactions) {
      const amountC = toCents(tx.amount);
      totalSharedCents += amountC;
      if (tx.paidBy === 'partner') {
        partnerPaidCents += amountC;
      } else {
        myPaidCents += amountC;
      }

      const txWeight =
        tx.customMyWeightPct !== undefined && tx.customMyWeightPct !== null
          ? tx.customMyWeightPct
          : settlement.myWeightPct;

      const txShare = Math.round(amountC * (txWeight / 100));
      myFairShareCents += txShare;
    }

    const partnerFairShareCents = totalSharedCents - myFairShareCents;
    const netCents = myPaidCents - myFairShareCents;

    let netReceiver: 'me' | 'partner' | 'none' = 'none';
    let netAmount = 0;
    if (netCents > 0) {
      netReceiver = 'me';
      netAmount = fromCents(netCents);
    } else if (netCents < 0) {
      netReceiver = 'partner';
      netAmount = fromCents(Math.abs(netCents));
    }

    return {
      settlement,
      sharedTransactions,
      totalShared: fromCents(totalSharedCents),
      myPaid: fromCents(myPaidCents),
      partnerPaid: fromCents(partnerPaidCents),
      myFairShare: fromCents(myFairShareCents),
      partnerFairShare: fromCents(partnerFairShareCents),
      netReceiver,
      netAmount,
    };
  },

  /**
   * Efetua a liquidação/fechamento do mês do casal:
   * 1. Marca couple_settlements como 'settled'
   * 2. Vincula settlement_id em todas as transações compartilhadas do mês
   * 3. Se houver diferença líquida (netAmount > 0), grava uma transferência neutra
   *    (`transferencia_interna`) com um só lado — o outro é o parceiro:
   *    - netReceiver === 'me': entra na conta indicada (destino)
   *    - netReceiver === 'partner': sai da conta indicada (origem)
   */
  async settleMonth(
    db: SQLiteDatabase,
    monthKey: string,
    accountId: string,
    options?: {
      date?: string;
      note?: string;
    }
  ): Promise<{ settlement: CoupleSettlement; transaction: Transaction | null }> {
    const summary = await this.getSharedSummary(db, monthKey);
    const { settlement, netReceiver, netAmount } = summary;

    if (settlement.status === 'settled') {
      throw new Error('Este mês já se encontra liquidado.');
    }

    const txHolder: { current: Transaction | null } = { current: null };
    const now = new Date();
    const nowIso = options?.date || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    // Leituras antes da transação: nome do parceiro e categoria do lançamento de acerto
    const hasNet = netAmount > 0 && netReceiver !== 'none';
    // "Nov/2026" (o título aparece no Extrato)
    const monthLabel = formatMonthShortBR(monthKey);
    const partnerName = hasNet ? await getPartnerName(db) : '';
    const settlementCategory = hasNet ? await getSettlementCategory(db) : null;

    await db.withTransactionAsync(async () => {
      let tx: Transaction | null = null;

      if (hasNet && settlementCategory) {
        // Recebi o acerto -> entra na conta; paguei -> sai da conta. Nunca é receita/despesa.
        // insertWithinTransaction: já estamos em transação (SQLite não aninha).
        const received = netReceiver === 'me';
        tx = await TransactionRepository.insertWithinTransaction(db, {
          title: received
            ? `Acerto do casal (${monthLabel}) — recebido de ${partnerName}`
            : `Acerto do casal (${monthLabel}) — pago para ${partnerName}`,
          description: options?.note || `Acerto de contas em comum de ${monthLabel}`,
          amount: netAmount,
          date: nowIso,
          classification: 'transferencia_interna',
          transferType: 'bank_to_bank',
          categoryId: settlementCategory.id,
          categoryName: settlementCategory.name,
          categoryIcon: settlementCategory.icon,
          categoryColor: settlementCategory.color,
          subcategory: 'Casal',
          accountId: received ? undefined : accountId,
          destinationAccountId: received ? accountId : undefined,
          isShared: false,
        }, { coupleSettlement: true });
      }

      txHolder.current = tx;
      const settledAt = Date.now();
      const settlementTxId = tx ? tx.id : null;

      // Grava o líquido do resumo (percentual de cada gasto), o mesmo do lançamento do
      // acerto; o valor da linha era só pelo peso da renda e ia errado para o histórico.
      await db.runAsync(
        `UPDATE couple_settlements
         SET status = 'settled',
             settlement_transaction_id = ?,
             my_paid_total = ?,
             partner_paid_total = ?,
             net_receiver = ?,
             net_settlement_amount = ?,
             settled_at = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          settlementTxId,
          summary.myPaid,
          summary.partnerPaid,
          netReceiver,
          netAmount,
          settledAt,
          settledAt,
          settlement.id,
        ]
      );

      await db.runAsync(
        `UPDATE transactions
         SET settlement_id = ?
         WHERE substr(date, 1, 7) = ? AND is_shared = 1 AND house_funding IS NULL AND (settlement_id IS NULL OR settlement_id = '')`,
        [settlement.id, monthKey]
      );
      // Espelho em `closures` (lote legacy_month com o mesmo id)
      await ClosureRepository.syncLegacyWithinTransaction(db, settlement.id);
    });

    const finalTx = txHolder.current;
    const updatedSettlement: CoupleSettlement = {
      ...settlement,
      status: 'settled',
      settlementTransactionId: finalTx ? finalTx.id : undefined,
      settledAt: Date.now(),
      updatedAt: Date.now(),
    };

    return { settlement: updatedSettlement, transaction: finalTx };
  },

  /**
   * Reabre um mês liquidado, desvinculando o acerto e revertendo a transação criada.
   */
  async reopenMonth(
    db: SQLiteDatabase,
    monthKey: string
  ): Promise<CoupleSettlement> {
    const existing = await db.getFirstAsync<CoupleSettlementRow>(
      'SELECT * FROM couple_settlements WHERE month_key = ?',
      [monthKey]
    );

    if (!existing) {
      throw new Error('Fechamento não encontrado para este mês.');
    }

    await db.withTransactionAsync(async () => {
      if (existing.settlement_transaction_id) {
        await TransactionRepository.deleteWithinTransaction(
          db,
          existing.settlement_transaction_id
        );
      }

      await db.runAsync(
        'UPDATE transactions SET settlement_id = NULL WHERE settlement_id = ?',
        [existing.id]
      );

      const now = Date.now();
      await db.runAsync(
        `UPDATE couple_settlements
         SET status = 'open',
             settlement_transaction_id = NULL,
             settled_at = NULL,
             updated_at = ?
         WHERE id = ?`,
        [now, existing.id]
      );
      await ClosureRepository.markLegacyRevertedWithinTransaction(db, existing.id);
    });

    return this.getSettlementByMonth(db, monthKey);
  },
};
