import { SQLiteDatabase } from 'expo-sqlite';
import {
  Account,
  Category,
  CategoryRule,
  CoupleGoal,
  CoupleSettlement,
  CreditCard,
  CreditCardInvoice,
  FixedExpense,
  InvoicePayment,
  PaymentMethod,
  SavingsGoal,
  Tag,
  Transaction,
} from '../types';
import { CoupleGoalRepository } from './repositories/CoupleGoalRepository';
import { SpendingEvent } from '../domain/events/events';
import { EventRepository } from './repositories/EventRepository';
import { insertFixedExpenseSkips, readFixedExpenseSkips } from './repositories/FixedExpenseRepository';
import { HouseBudgetRepository, HouseBudgetSyncItem } from './repositories/HouseBudgetRepository';
import { SplitRuleRepository } from './repositories/SplitRuleRepository';
import { isHouseFunding } from '../domain/household';
import { CoupleSplitRule } from '../domain/splitRules';
import { Closure } from '../domain/closures';
import { ClosureRepository, CLOSURE_DIVERGENCES_KEY } from './repositories/ClosureRepository';
import { SETTING_KEYS } from './repositories/AppSettingsRepository';
import { backfillLegacyClosures } from './migrations/v15_closures';
import { repairLegacySettlementNets } from './migrations/v16_legacy_settlement_net';
import { createSchema, seedEssentials } from './schema';
import { backfillInvoicePaymentTransactions } from './invoicePaymentLedger';
import {
  normalizeLegacyCoupleSettlements,
  normalizeTransferIcon,
} from './migrations/v12_lote1_icons_and_indexes';
import { normalizeSettlementTitles } from './migrations/v13_settlement_titles';

/**
 * Configurações que nunca saem do aparelho: credenciais (chave E2EE do casal,
 * tokens do Drive) e estado do pareamento. Não vão para o backup e, ao restaurar,
 * as do aparelho atual são mantidas (um backup não clona pareamento).
 */
const DEVICE_ONLY_SETTING_KEYS = [
  'couple_secret_key',
  'couple_device_role',
  'couple_sync_folder_id',
  'pending_couple_sync',
  'last_couple_sync_date',
  'gdrive_access_token',
  'gdrive_refresh_token',
  // Conflitos de lotes: relativos ao estado deste aparelho, recalculados a cada sincronização
  CLOSURE_DIVERGENCES_KEY,
  // Gravador de Diagnóstico da captura: registros e interruptor ficam no aparelho que capturou
  SETTING_KEYS.notificationDiagnosticsEnabled,
  SETTING_KEYS.notificationDiagnosticsLog,
  // Chave Pix da outra pessoa: vale enquanto este aparelho estiver conectado a ela
  SETTING_KEYS.partnerPixKey,
  // Alertas de teto já enviados: um backup de outro aparelho não deve repetir nem calar os deste
  SETTING_KEYS.budgetAlertsSent,
  // Bloqueio com digital: restaurar num celular sem digital nem PIN não pode trancar o app
  SETTING_KEYS.appLockEnabled,
  // Cópias feitas antes de atualizar: são arquivos deste aparelho
  SETTING_KEYS.preUpdateCopies,
  SETTING_KEYS.lastFileBackupDate,
  // Lembrete do backup em arquivo: compara com o arquivo que saiu deste aparelho
  SETTING_KEYS.fileBackupMark,
  SETTING_KEYS.backupReminderFrequency,
  SETTING_KEYS.backupReminderSnoozedDay,
  // Arquivo do Drive que este aparelho grava: restaurar o backup de outro celular não pode
  // fazer os dois escreverem no mesmo arquivo
  'last_cloud_backup_file_id',
  // Versão do app da outra pessoa: relida a cada sincronização
  SETTING_KEYS.partnerPayloadVersion,
] as const;

const DEVICE_ONLY_SQL_LIST = DEVICE_ONLY_SETTING_KEYS.map((k) => `'${k}'`).join(', ');
const isDeviceOnlySetting = (key: string): boolean =>
  (DEVICE_ONLY_SETTING_KEYS as readonly string[]).includes(key);

export interface AppSettingItem {
  key: string;
  value: string;
}

export interface TransactionTagItem {
  transaction_id: string;
  tag_id: string;
}

export interface BackupPayloadData {
  version?: number;
  exportedAt?: string;
  categories: Category[];
  transactions: Transaction[];
  paymentMethods?: PaymentMethod[];
  fixedExpenses?: FixedExpense[];
  creditCards?: CreditCard[];
  creditCardInvoices?: CreditCardInvoice[];
  invoicePayments?: InvoicePayment[];
  savingsGoals?: SavingsGoal[];
  accounts?: Account[];
  tags?: Tag[];
  transactionTags?: TransactionTagItem[];
  categoryRules?: CategoryRule[];
  coupleSettlements?: CoupleSettlement[];
  /** Metas do casal (v10); backups antigos não têm */
  coupleGoals?: CoupleGoal[];
  /** Regras de divisão do casal (v14); backups antigos não têm */
  coupleSplitRules?: CoupleSplitRule[];
  /** Orçamento da casa (v23); backups antigos não têm */
  houseBudgets?: HouseBudgetSyncItem[];
  /** v24: viagens e eventos */
  spendingEvents?: SpendingEvent[];
  /** Lotes de fechamento (v15); backups antigos não têm — os acertos mensais viram lotes ao restaurar */
  closures?: Closure[];
  appSettings?: AppSettingItem[];
}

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

/**
 * Exporta o banco de dados completo (16 tabelas do schema único) para uma string JSON estruturada.
 * Por guardrail estrito, comprovantes/fotos locais (receipt_uri) são omitidos para tráfego em nuvem.
 */
export async function exportDatabaseToBackupJSON(
  db: SQLiteDatabase,
  options?: { includeReceiptUris?: boolean }
): Promise<string> {
  const [
    rawCategories,
    rawSubcategories,
    paymentMethods,
    accounts,
    creditCards,
    creditCardInvoices,
    invoicePayments,
    savingsGoals,
    fixedExpenses,
    rawTransactions,
    tags,
    transactionTags,
    categoryRules,
    coupleSettlements,
    appSettings,
  ] = await Promise.all([
    db.getAllAsync<{
      id: string;
      name: string;
      classification: string;
      icon: string;
      color: string;
      budget_limit: number | null;
      favorite_subcategory: string | null;
      display_order: number;
      include_in_couple_income?: number;
      account_id?: string | null;
      is_active?: number;
    }>('SELECT * FROM categories ORDER BY display_order ASC, name ASC'),
    db.getAllAsync<{
      category_id: string;
      name: string;
      display_order: number;
    }>('SELECT * FROM category_subcategories ORDER BY display_order ASC'),
    db.getAllAsync<{
      id: string;
      name: string;
      icon: string;
      color: string;
      is_favorite: number;
      display_order: number;
      account_id: string | null;
    }>('SELECT * FROM payment_methods ORDER BY display_order ASC'),
    db.getAllAsync<{
      id: string;
      name: string;
      type: string;
      balance: number;
      color: string;
      icon: string;
      is_favorite: number;
      is_active: number;
      display_order: number;
      created_at: number;
      institution: string | null;
      modality: string | null;
    }>('SELECT * FROM accounts ORDER BY display_order ASC'),
    db.getAllAsync<{
      id: string;
      name: string;
      last_digits: string | null;
      credit_limit: number;
      closing_day: number;
      due_day: number;
      color: string;
      icon: string;
      account_id: string | null;
      is_active: number;
      created_at: number;
      institution: string | null;
    }>('SELECT * FROM credit_cards ORDER BY created_at ASC'),
    db.getAllAsync<{
      id: string;
      credit_card_id: string;
      period_start: string;
      period_end: string;
      due_date: string;
      total_amount: number;
      paid_amount: number;
      status: string;
      created_at: number;
    }>('SELECT * FROM credit_card_invoices ORDER BY period_start ASC'),
    db.getAllAsync<{
      id: string;
      credit_card_id: string;
      invoice_id: string;
      amount: number;
      date: string;
      note: string | null;
      created_at: number;
    }>('SELECT * FROM invoice_payments ORDER BY date ASC'),
    db.getAllAsync<{
      id: string;
      name: string;
      target_amount: number;
      current_amount: number;
      target_date: string | null;
      color: string;
      icon: string;
      account_id: string | null;
      yield_label: string | null;
      auto_amount: number | null;
      auto_day: number | null;
      auto_account_id: string | null;
      provision_fixed_id: string | null;
      is_completed: number;
      created_at: number;
    }>('SELECT * FROM savings_goals ORDER BY created_at ASC'),
    db.getAllAsync<{
      id: string;
      title: string;
      amount: number;
      category_id: string;
      category_name: string;
      category_icon: string;
      category_color: string;
      subcategory: string | null;
      payment_method_id: string | null;
      payment_method_name: string | null;
      recurrence: string;
      custom_interval_months: number | null;
      due_day: number;
      duration_mode: string;
      duration_months: number | null;
      end_date: string | null;
      start_date: string;
      active: number;
      created_at: number;
    }>('SELECT * FROM fixed_expenses ORDER BY due_day ASC'),
    db.getAllAsync<{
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
      import_hash: string | null;
      external_id?: string | null;
      receipt_uri: string | null;
      installment_group_id: string | null;
      installment_number: number | null;
      total_installments: number | null;
      account_id: string | null;
      destination_account_id: string | null;
      savings_goal_id: string | null;
      transfer_type: string | null;
      is_shared: number | null;
      paid_by: string | null;
      custom_my_weight_pct: number | null;
      custom_partner_weight_pct: number | null;
      house_funding: string | null;
      event_id: string | null;
      settlement_id: string | null;
      closure_id: string | null;
      created_at: number;
      updated_at: number | null;
    }>('SELECT * FROM transactions ORDER BY date DESC, created_at DESC'),
    db.getAllAsync<Tag>('SELECT * FROM tags ORDER BY name ASC'),
    db.getAllAsync<TransactionTagItem>('SELECT * FROM transaction_tags'),
    db.getAllAsync<{
      id: string;
      pattern: string;
      category_id: string;
      category_name: string;
      subcategory: string | null;
      payment_method_id: string | null;
      payment_method_name: string | null;
      match_count: number;
      last_used_at: number;
    }>('SELECT * FROM category_rules ORDER BY match_count DESC'),
    db.getAllAsync<{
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
    }>('SELECT * FROM couple_settlements ORDER BY month_key ASC'),
    db.getAllAsync<AppSettingItem>(
      `SELECT key, value FROM app_settings WHERE key NOT IN (${DEVICE_ONLY_SQL_LIST})`
    ),
  ]);
  // Metas do casal (inclusive as excluídas, para o "apagado" não voltar no outro aparelho)
  const coupleGoals = await CoupleGoalRepository.getAllIncludingDeleted(db);
  const coupleSplitRules = await SplitRuleRepository.getAll(db);
  const houseBudgets = await HouseBudgetRepository.getAllIncludingDeleted(db);
  const spendingEvents = await EventRepository.getAll(db);
  const fixedSkips = await readFixedExpenseSkips(db);
  const closures = await ClosureRepository.getAll(db);

  // Agrupa subcategorias
  const subcatMap = new Map<string, string[]>();
  for (const s of rawSubcategories) {
    const list = subcatMap.get(s.category_id) || [];
    list.push(s.name);
    subcatMap.set(s.category_id, list);
  }

  const categories: Category[] = rawCategories.map((c) => ({
    id: c.id,
    name: c.name,
    classification: c.classification as Category['classification'],
    icon: c.icon,
    color: c.color,
    budgetLimit: c.budget_limit ?? undefined,
    favoriteSubcategory: c.favorite_subcategory ?? undefined,
    subcategories: subcatMap.get(c.id) || [],
    order: c.display_order,
    accountId: c.account_id ?? undefined,
    includeInCoupleIncome: c.include_in_couple_income !== 0,
    isActive: c.is_active !== 0,
  }));

  const transactions: Transaction[] = rawTransactions.map((tx) => ({
    id: tx.id,
    title: tx.title,
    description: tx.description ?? undefined,
    amount: tx.amount,
    date: tx.date,
    classification: tx.classification as Transaction['classification'],
    categoryId: tx.category_id,
    categoryName: tx.category_name,
    categoryIcon: tx.category_icon,
    categoryColor: tx.category_color,
    subcategory: tx.subcategory ?? undefined,
    paymentMethodId: tx.payment_method_id ?? undefined,
    paymentMethodName: tx.payment_method_name ?? undefined,
    creditCardId: tx.credit_card_id ?? undefined,
    accountId: tx.account_id ?? undefined,
    destinationAccountId: tx.destination_account_id ?? undefined,
    savingsGoalId: tx.savings_goal_id ?? undefined,
    transferType: (tx.transfer_type as Transaction['transferType']) ?? undefined,
    isShared: tx.is_shared === 1,
    paidBy: (tx.paid_by as 'me' | 'partner') ?? undefined,
    customMyWeightPct: tx.custom_my_weight_pct ?? undefined,
    customPartnerWeightPct: tx.custom_partner_weight_pct ?? undefined,
    houseFunding: isHouseFunding(tx.house_funding) ? tx.house_funding : undefined,
    eventId: tx.event_id ?? undefined,
    settlementId: tx.settlement_id ?? undefined,
    closureId: tx.closure_id ?? undefined,
    isFixed: tx.is_fixed === 1,
    fixedExpenseId: tx.fixed_expense_id ?? undefined,
    importHash: tx.import_hash ?? undefined,
    externalId: tx.external_id ?? undefined,
    // Termos Proibitivos: Comprovantes/fotos não trafegam na nuvem
    receiptUri: options?.includeReceiptUris ? (tx.receipt_uri ?? undefined) : undefined,
    installmentGroupId: tx.installment_group_id ?? undefined,
    installmentNumber: tx.installment_number ?? undefined,
    totalInstallments: tx.total_installments ?? undefined,
    createdAt: tx.created_at,
    // Última edição: o sync do casal decide por ela qual versão do item vale
    updatedAt: tx.updated_at ?? undefined,
  }));

  const payload: BackupPayloadData = {
    version: 8,
    exportedAt: new Date().toISOString(),
    categories,
    transactions,
    paymentMethods: paymentMethods.map((pm) => ({
      id: pm.id,
      name: pm.name,
      icon: pm.icon,
      color: pm.color,
      isFavorite: pm.is_favorite === 1,
      order: pm.display_order,
      accountId: pm.account_id ?? undefined,
    })),
    accounts: accounts.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type as Account['type'],
      balance: a.balance,
      color: a.color,
      icon: a.icon,
      isFavorite: a.is_favorite === 1,
      isActive: a.is_active === 1,
      order: a.display_order,
      createdAt: a.created_at,
      institution: (a.institution as Account['institution']) ?? undefined,
      modality: (a.modality as Account['modality']) ?? undefined,
    })),
    creditCards: creditCards.map((c) => ({
      id: c.id,
      name: c.name,
      lastDigits: c.last_digits ?? undefined,
      limit: c.credit_limit,
      closingDay: c.closing_day,
      dueDay: c.due_day,
      color: c.color,
      icon: c.icon,
      accountId: c.account_id ?? undefined,
      isActive: c.is_active === 1,
      createdAt: c.created_at,
      institution: (c.institution as CreditCard['institution']) ?? undefined,
    })),
    creditCardInvoices: creditCardInvoices.map((inv) => ({
      id: inv.id,
      creditCardId: inv.credit_card_id,
      periodStart: inv.period_start,
      periodEnd: inv.period_end,
      dueDate: inv.due_date,
      totalAmount: inv.total_amount,
      paidAmount: inv.paid_amount,
      status: inv.status as CreditCardInvoice['status'],
      createdAt: inv.created_at,
    })),
    invoicePayments: invoicePayments.map((ip) => ({
      id: ip.id,
      creditCardId: ip.credit_card_id,
      invoiceId: ip.invoice_id,
      amount: ip.amount,
      date: ip.date,
      note: ip.note ?? undefined,
      createdAt: ip.created_at,
    })),
    savingsGoals: savingsGoals.map((sg) => ({
      id: sg.id,
      name: sg.name,
      targetAmount: sg.target_amount,
      currentAmount: sg.current_amount,
      targetDate: sg.target_date ?? undefined,
      color: sg.color,
      icon: sg.icon,
      accountId: sg.account_id ?? undefined,
      yieldLabel: sg.yield_label ?? undefined,
      autoAmount: sg.auto_amount ?? undefined,
      autoDay: sg.auto_day ?? undefined,
      autoAccountId: sg.auto_account_id ?? undefined,
      provisionFixedId: sg.provision_fixed_id ?? undefined,
      isCompleted: sg.is_completed === 1,
      createdAt: sg.created_at,
    })),
    fixedExpenses: fixedExpenses.map((fe) => ({
      id: fe.id,
      title: fe.title,
      amount: fe.amount,
      categoryId: fe.category_id,
      categoryName: fe.category_name,
      categoryIcon: fe.category_icon,
      categoryColor: fe.category_color,
      subcategory: fe.subcategory ?? undefined,
      paymentMethodId: fe.payment_method_id ?? undefined,
      paymentMethodName: fe.payment_method_name ?? undefined,
      recurrence: fe.recurrence as FixedExpense['recurrence'],
      customIntervalMonths: fe.custom_interval_months ?? undefined,
      dueDay: fe.due_day,
      durationMode: fe.duration_mode as FixedExpense['durationMode'],
      durationMonths: fe.duration_months ?? undefined,
      endDate: fe.end_date ?? undefined,
      startDate: fe.start_date,
      active: fe.active === 1,
      createdAt: fe.created_at,
      skippedDates: fixedSkips.get(fe.id),
    })),
    tags,
    transactionTags,
    categoryRules: categoryRules.map((cr) => ({
      id: cr.id,
      pattern: cr.pattern,
      categoryId: cr.category_id,
      categoryName: cr.category_name,
      subcategory: cr.subcategory ?? undefined,
      paymentMethodId: cr.payment_method_id ?? undefined,
      paymentMethodName: cr.payment_method_name ?? undefined,
      matchCount: cr.match_count,
      lastUsedAt: cr.last_used_at,
    })),
    coupleSettlements: coupleSettlements.map((cs) => ({
      id: cs.id,
      monthKey: cs.month_key,
      myCalculatedIncome: cs.my_calculated_income,
      myOverrideIncome: cs.my_override_income ?? undefined,
      partnerIncome: cs.partner_income,
      myWeightPct: cs.my_weight_pct,
      partnerWeightPct: cs.partner_weight_pct,
      isManualWeight: cs.is_manual_weight === 1,
      myPaidTotal: cs.my_paid_total,
      partnerPaidTotal: cs.partner_paid_total,
      netReceiver: (cs.net_receiver as CoupleSettlement['netReceiver']) ?? 'none',
      netSettlementAmount: cs.net_settlement_amount,
      status: cs.status as CoupleSettlement['status'],
      settlementTransactionId: cs.settlement_transaction_id ?? undefined,
      settledAt: cs.settled_at ?? undefined,
      updatedAt: cs.updated_at,
    })),
    coupleGoals,
    coupleSplitRules,
    houseBudgets,
    spendingEvents,
    closures,
    appSettings,
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Substitui todas as 16 tabelas do banco de dados com base no payload JSON de backup,
 * respeitando ordem topológica estrita de exclusão (filhas antes de pais) e inserção.
 * DEVE ser chamada dentro de uma transação aberta (com withTransactionAsync).
 */
export async function replaceDatabaseDataFromBackup(
  db: SQLiteDatabase,
  data: BackupPayloadData
): Promise<void> {
  if (!data || !Array.isArray(data.categories) || !Array.isArray(data.transactions)) {
    throw new Error('Formato de backup inválido: categories e transactions são obrigatórios.');
  }

  for (const cat of data.categories) {
    if (!cat.id || !cat.name || !cat.classification) {
      throw new Error('Categoria inválida encontrada no arquivo JSON de backup.');
    }
  }

  // Banco de versão anterior ainda não reparado: garante tabelas e colunas
  // (ex.: payment_methods.account_id) antes dos DELETE/INSERT abaixo
  await createSchema(db);

  // 1. Limpeza em ordem topológica estrita de Foreign Keys (filhas antes de pais)
  // Fila de notificações (v18): estado do aparelho, não vai no backup; aponta para
  // contas, cartões e lançamentos que estão sendo trocados
  await db.runAsync('DELETE FROM notification_inbox');
  await db.runAsync('DELETE FROM transaction_tags');
  await db.runAsync('DELETE FROM closures');
  await db.runAsync('DELETE FROM transactions');
  await db.runAsync('DELETE FROM fixed_expense_skips');
  await db.runAsync('DELETE FROM fixed_expenses');
  await db.runAsync('DELETE FROM invoice_payments');
  await db.runAsync('DELETE FROM credit_card_invoices');
  await db.runAsync('DELETE FROM credit_cards');
  await db.runAsync('DELETE FROM savings_goals');
  await db.runAsync('DELETE FROM couple_settlements');
  await db.runAsync('DELETE FROM couple_goals');
  await db.runAsync('DELETE FROM couple_split_rules');
  await db.runAsync('DELETE FROM house_budgets');
  await db.runAsync('DELETE FROM spending_events');
  await db.runAsync('DELETE FROM accounts');
  await db.runAsync('DELETE FROM category_subcategories');
  await db.runAsync('DELETE FROM categories');
  await db.runAsync('DELETE FROM payment_methods');
  await db.runAsync('DELETE FROM tags');
  await db.runAsync('DELETE FROM category_rules');
  if (Array.isArray(data.appSettings) && data.appSettings.length > 0) {
    await db.runAsync(`DELETE FROM app_settings WHERE key NOT IN (${DEVICE_ONLY_SQL_LIST})`);
  }
  // Tombstones do sync do casal são estado do aparelho (não vão no backup). A limpeza
  // acima os gravou para cada gasto em comum: sem apagar, o próximo sync apagaria
  // os dados da outra pessoa. O que faltar no backup volta pelo sync do parceiro.
  await db.runAsync('DELETE FROM sync_tombstones');

  // 2. Inserção: Contas Bancárias e Carteiras (Pai de Caixinhas, Cartões e Transações)
  if (Array.isArray(data.accounts) && data.accounts.length > 0) {
    const accStmt = await db.prepareAsync(
      `INSERT INTO accounts (id, name, type, balance, color, icon, is_favorite, is_active, display_order, created_at, institution, modality)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      for (let i = 0; i < data.accounts.length; i++) {
        const a = data.accounts[i];
        await accStmt.executeAsync([
          a.id,
          a.name,
          a.type,
          a.balance,
          a.color || '#8B5CF6',
          a.icon || 'business-outline',
          a.isFavorite ? 1 : 0,
          a.isActive ? 1 : 0,
          a.order !== undefined ? a.order : i,
          a.createdAt || Date.now(),
          a.institution ?? null,
          a.modality ?? null,
        ]);
      }
    } finally {
      await accStmt.finalizeAsync();
    }
  }

  // 3. Inserção: Categorias e Subcategorias
  const backupAccountIds = new Set((data.accounts ?? []).map((a) => a.id));
  const catStmt = await db.prepareAsync(
    `INSERT INTO categories (id, name, classification, icon, color, budget_limit, favorite_subcategory, display_order, include_in_couple_income, account_id, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const subStmt = await db.prepareAsync(
    'INSERT INTO category_subcategories (category_id, name, display_order) VALUES (?, ?, ?)'
  );
  try {
    for (let i = 0; i < data.categories.length; i++) {
      const cat = data.categories[i];
      const order = cat.order !== undefined ? cat.order : i;
      // Backups antigos não trazem a flag: reembolsos ficam fora da renda do casal
      const includeInIncome =
        (cat.includeInCoupleIncome ?? cat.id !== 'cat-reembolsos') ? 1 : 0;
      // Vínculo categoria → conta só vale se a conta veio no mesmo backup
      const categoryAccountId =
        cat.accountId && backupAccountIds.has(cat.accountId) ? cat.accountId : null;
      await catStmt.executeAsync([
        cat.id,
        cat.name,
        cat.classification,
        cat.icon || 'category',
        cat.color || '#6366F1',
        cat.budgetLimit ?? null,
        cat.favoriteSubcategory ?? null,
        order,
        includeInIncome,
        categoryAccountId,
        cat.isActive === false ? 0 : 1,
      ]);

      if (Array.isArray(cat.subcategories)) {
        for (let s = 0; s < cat.subcategories.length; s++) {
          await subStmt.executeAsync([cat.id, cat.subcategories[s], s]);
        }
      }
    }
  } finally {
    await catStmt.finalizeAsync();
    await subStmt.finalizeAsync();
  }

  // 4. Inserção: Formas de Pagamento
  if (Array.isArray(data.paymentMethods) && data.paymentMethods.length > 0) {
    const pmStmt = await db.prepareAsync(
      `INSERT INTO payment_methods (id, name, icon, color, is_favorite, display_order, account_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      for (let i = 0; i < data.paymentMethods.length; i++) {
        const pm = data.paymentMethods[i];
        const order = pm.order !== undefined ? pm.order : i;
        await pmStmt.executeAsync([
          pm.id,
          pm.name,
          pm.icon || 'flash-outline',
          pm.color || '#10B981',
          pm.isFavorite ? 1 : 0,
          order,
          pm.accountId && backupAccountIds.has(pm.accountId) ? pm.accountId : null,
        ]);
      }
    } finally {
      await pmStmt.finalizeAsync();
    }
  }

  // 5. Inserção: Cartões de Crédito
  if (Array.isArray(data.creditCards) && data.creditCards.length > 0) {
    const ccStmt = await db.prepareAsync(
      `INSERT INTO credit_cards (id, name, last_digits, credit_limit, closing_day, due_day, color, icon, account_id, is_active, created_at, institution)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      for (const cc of data.creditCards) {
        await ccStmt.executeAsync([
          cc.id,
          cc.name,
          cc.lastDigits ?? null,
          cc.limit,
          cc.closingDay,
          cc.dueDay,
          cc.color,
          cc.icon || 'card-outline',
          cc.accountId ?? null,
          cc.isActive ? 1 : 0,
          cc.createdAt || Date.now(),
          cc.institution ?? null,
        ]);
      }
    } finally {
      await ccStmt.finalizeAsync();
    }
  }

  // 6. Inserção: Caixinhas e Metas
  if (Array.isArray(data.savingsGoals) && data.savingsGoals.length > 0) {
    const sgStmt = await db.prepareAsync(
      `INSERT INTO savings_goals (id, name, target_amount, current_amount, target_date, color, icon, account_id, yield_label, is_completed, created_at, auto_amount, auto_day, auto_account_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      for (const sg of data.savingsGoals) {
        await sgStmt.executeAsync([
          sg.id,
          sg.name,
          sg.targetAmount,
          sg.currentAmount,
          sg.targetDate ?? null,
          sg.color,
          sg.icon,
          sg.accountId ?? null,
          sg.yieldLabel ?? null,
          sg.isCompleted ? 1 : 0,
          sg.createdAt || Date.now(),
          sg.autoAmount ?? null,
          sg.autoDay ?? null,
          sg.autoAccountId ?? null,
        ]);
      }
    } finally {
      await sgStmt.finalizeAsync();
    }
  }

  // 7. Inserção: Acertos Mensais do Casal (couple_settlements)
  if (Array.isArray(data.coupleSettlements) && data.coupleSettlements.length > 0) {
    const csStmt = await db.prepareAsync(
      `INSERT INTO couple_settlements (
        id, month_key, my_calculated_income, my_override_income, partner_income,
        my_weight_pct, partner_weight_pct, is_manual_weight, my_paid_total,
        partner_paid_total, net_receiver, net_settlement_amount, status,
        settlement_transaction_id, settled_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      for (const cs of data.coupleSettlements) {
        await csStmt.executeAsync([
          cs.id,
          cs.monthKey,
          cs.myCalculatedIncome,
          cs.myOverrideIncome ?? null,
          cs.partnerIncome,
          cs.myWeightPct,
          cs.partnerWeightPct,
          cs.isManualWeight ? 1 : 0,
          cs.myPaidTotal,
          cs.partnerPaidTotal,
          cs.netReceiver ?? null,
          cs.netSettlementAmount,
          cs.status,
          cs.settlementTransactionId ?? null,
          cs.settledAt ?? null,
          cs.updatedAt || Date.now(),
        ]);
      }
    } finally {
      await csStmt.finalizeAsync();
    }
  }

  // 7b. Inserção: Metas do Casal (couple_goals, v10)
  if (Array.isArray(data.coupleGoals)) {
    for (const g of data.coupleGoals) {
      if (!g?.id || !g.name || !(g.targetAmount > 0)) continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO couple_goals (id, name, target_amount, target_date, icon, color,
           my_contributed, partner_contributed, created_at, updated_at, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          g.id,
          g.name,
          g.targetAmount,
          g.targetDate ?? null,
          g.icon || 'heart',
          g.color || '#8B5CF6',
          g.myContributed || 0,
          g.partnerContributed || 0,
          g.createdAt || Date.now(),
          g.updatedAt || Date.now(),
          g.isDeleted ? 1 : 0,
        ]
      );
    }
  }

  // 7c. Inserção: Orçamento da casa (v23)
  if (Array.isArray(data.houseBudgets)) await HouseBudgetRepository.restoreWithinTransaction(db, data.houseBudgets);

  // 7d. Inserção: Viagens e eventos (v24)
  if (Array.isArray(data.spendingEvents)) await EventRepository.restoreWithinTransaction(db, data.spendingEvents);

  // 8. Inserção: Tags
  if (Array.isArray(data.tags) && data.tags.length > 0) {
    const tagStmt = await db.prepareAsync(
      'INSERT INTO tags (id, name, color, icon, created_at) VALUES (?, ?, ?, ?, ?)'
    );
    try {
      for (const t of data.tags) {
        await tagStmt.executeAsync([
          t.id,
          t.name,
          t.color || '#6366F1',
          t.icon || 'pricetag',
          t.createdAt || Date.now(),
        ]);
      }
    } finally {
      await tagStmt.finalizeAsync();
    }
  }

  // 9. Inserção: Regras de Auto-Categorização
  if (Array.isArray(data.categoryRules) && data.categoryRules.length > 0) {
    const crStmt = await db.prepareAsync(
      `INSERT INTO category_rules (id, pattern, category_id, category_name, subcategory, payment_method_id, payment_method_name, match_count, last_used_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      for (const cr of data.categoryRules) {
        await crStmt.executeAsync([
          cr.id,
          cr.pattern,
          cr.categoryId,
          cr.categoryName,
          cr.subcategory ?? null,
          cr.paymentMethodId ?? null,
          cr.paymentMethodName ?? null,
          cr.matchCount,
          cr.lastUsedAt || Date.now(),
        ]);
      }
    } finally {
      await crStmt.finalizeAsync();
    }
  }

  // 9b. Inserção: Regras de divisão do casal (v14) — só de categorias que vieram no backup
  if (Array.isArray(data.coupleSplitRules)) {
    const categoryIds = new Set(data.categories.map((c) => c.id));
    for (const r of data.coupleSplitRules) {
      if (!r?.id || !categoryIds.has(r.categoryId)) continue;
      if (r.mode !== 'proportional' && r.mode !== 'fixed') continue;
      const myPct =
        r.mode === 'fixed' && typeof r.myPct === 'number'
          ? Math.max(0, Math.min(100, r.myPct))
          : null;
      if (r.mode === 'fixed' && myPct === null) continue;
      await db.runAsync(
        `INSERT OR IGNORE INTO couple_split_rules (id, category_id, subcategory, mode, my_pct, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.categoryId, r.subcategory ?? '', r.mode, myPct, Date.now(), Date.now()]
      );
    }
  }

  // 11. Inserção: Faturas de Cartão
  if (Array.isArray(data.creditCardInvoices) && data.creditCardInvoices.length > 0) {
    const invStmt = await db.prepareAsync(
      `INSERT INTO credit_card_invoices (id, credit_card_id, period_start, period_end, due_date, total_amount, paid_amount, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      for (const inv of data.creditCardInvoices) {
        await invStmt.executeAsync([
          inv.id,
          inv.creditCardId,
          inv.periodStart,
          inv.periodEnd,
          inv.dueDate,
          inv.totalAmount,
          inv.paidAmount,
          inv.status,
          inv.createdAt || Date.now(),
        ]);
      }
    } finally {
      await invStmt.finalizeAsync();
    }
  }

  // 12. Inserção: Despesas Fixas
  if (Array.isArray(data.fixedExpenses) && data.fixedExpenses.length > 0) {
    const feStmt = await db.prepareAsync(
      `INSERT INTO fixed_expenses (
        id, title, amount, category_id, category_name, category_icon, category_color,
        subcategory, payment_method_id, payment_method_name, recurrence, custom_interval_months,
        due_day, duration_mode, duration_months, end_date, start_date, active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      for (const fe of data.fixedExpenses) {
        await feStmt.executeAsync([
          fe.id,
          fe.title,
          fe.amount,
          fe.categoryId,
          fe.categoryName,
          fe.categoryIcon,
          fe.categoryColor,
          fe.subcategory ?? null,
          fe.paymentMethodId ?? null,
          fe.paymentMethodName ?? null,
          fe.recurrence,
          fe.customIntervalMonths ?? null,
          fe.dueDay,
          fe.durationMode,
          fe.durationMonths ?? null,
          fe.endDate ?? null,
          fe.startDate,
          fe.active ? 1 : 0,
          fe.createdAt || Date.now(),
        ]);
      }
    } finally {
      await feStmt.finalizeAsync();
    }
  }

  // Vencimentos ignorados (v25); backup antigo não tem
  for (const fe of data.fixedExpenses ?? []) {
    if (!Array.isArray(fe.skippedDates)) continue;
    await insertFixedExpenseSkips(db, fe.id, fe.skippedDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  }

  // 12b. Vínculo caixinha → fixa provisionada (v21). Vem depois das fixas por
  // causa da chave estrangeira; vínculo para uma fixa que não veio é ignorado.
  for (const sg of data.savingsGoals ?? []) {
    if (!sg.provisionFixedId) continue;
    await db.runAsync(
      `UPDATE savings_goals SET provision_fixed_id = ?
       WHERE id = ? AND EXISTS (SELECT 1 FROM fixed_expenses WHERE id = ?)`,
      [sg.provisionFixedId, sg.id, sg.provisionFixedId]
    );
  }

  // 13. Inserção: Transações
  if (data.transactions.length > 0) {
    const fallbackCategoryId = data.categories[0]?.id;
    const validCategoryIds = new Set(data.categories.map((c) => c.id));
    const cardRows = await db.getAllAsync<{ id: string }>('SELECT id FROM credit_cards');
    const validCardIds = new Set(cardRows.map((c) => c.id));
    const accountRows = await db.getAllAsync<{ id: string }>('SELECT id FROM accounts');
    const validAccountIds = new Set(accountRows.map((a) => a.id));
    const goalRows = await db.getAllAsync<{ id: string }>('SELECT id FROM savings_goals');
    const validGoalIds = new Set(goalRows.map((g) => g.id));
    const validEventIds = new Set((await EventRepository.getAll(db)).map((e) => e.id));

    const txStmt = await db.prepareAsync(
      `INSERT INTO transactions (
        id, title, description, amount, date, classification, category_id,
        category_name, category_icon, category_color, subcategory, payment_method_id,
        payment_method_name, credit_card_id, is_fixed, fixed_expense_id, import_hash, external_id,
        receipt_uri, installment_group_id, installment_number, total_installments,
        account_id, destination_account_id, savings_goal_id, transfer_type,
        is_shared, paid_by, custom_my_weight_pct, custom_partner_weight_pct, house_funding, event_id, settlement_id, closure_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      for (const tx of data.transactions) {
        const resolvedCatId = validCategoryIds.has(tx.categoryId)
          ? tx.categoryId
          : fallbackCategoryId;

        const resolvedCardId =
          tx.creditCardId && validCardIds.has(tx.creditCardId)
            ? tx.creditCardId
            : null;

        const resolvedAccountId =
          tx.accountId && validAccountIds.has(tx.accountId)
            ? tx.accountId
            : null;

        const resolvedDestAccountId =
          tx.destinationAccountId && validAccountIds.has(tx.destinationAccountId)
            ? tx.destinationAccountId
            : null;

        const resolvedGoalId =
          tx.savingsGoalId && validGoalIds.has(tx.savingsGoalId)
            ? tx.savingsGoalId
            : null;

        await txStmt.executeAsync([
          tx.id,
          tx.title,
          tx.description ?? null,
          tx.amount,
          normalizeDate(tx.date),
          tx.classification,
          resolvedCatId,
          tx.categoryName,
          tx.categoryIcon || 'category',
          tx.categoryColor || '#6366F1',
          tx.subcategory ?? null,
          tx.paymentMethodId ?? null,
          tx.paymentMethodName ?? null,
          resolvedCardId,
          tx.isFixed ? 1 : 0,
          tx.fixedExpenseId ?? null,
          tx.importHash ?? null,
          tx.externalId ?? null,
          tx.receiptUri ?? null,
          tx.installmentGroupId ?? null,
          tx.installmentNumber ?? null,
          tx.totalInstallments ?? null,
          resolvedAccountId,
          resolvedDestAccountId,
          resolvedGoalId,
          tx.transferType ?? null,
          tx.isShared ? 1 : 0,
          tx.paidBy ?? 'me',
          tx.customMyWeightPct ?? null,
          tx.customPartnerWeightPct ?? null,
          isHouseFunding(tx.houseFunding) ? tx.houseFunding : null,
          tx.eventId && validEventIds.has(tx.eventId) ? tx.eventId : null,
          tx.settlementId ?? null,
          tx.closureId ?? null,
          tx.createdAt || Date.now(),
          tx.updatedAt ?? null,
        ]);
      }
    } finally {
      await txStmt.finalizeAsync();
    }
  }

  // 13b. Inserção: Lotes de fechamento (v15)
  if (Array.isArray(data.closures)) {
    for (const c of data.closures) {
      if (!c?.id || !c.periodStart || !c.periodEnd) continue;
      if (c.kind !== 'couple_settlement' && c.kind !== 'month_close') continue;
      if (!['open_until', 'custom_range', 'legacy_month'].includes(c.scopeMode)) continue;
      const netReceiver = c.netReceiver === 'me' || c.netReceiver === 'partner' || c.netReceiver === 'none'
        ? c.netReceiver
        : null;
      await db.runAsync(
        `INSERT OR IGNORE INTO closures (
           id, kind, scope_mode, period_start, period_end, status, item_count, my_paid, partner_paid,
           net_receiver, net_amount, transfer_transaction_id, account_id, snapshot_json, created_at, confirmed_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          c.id, c.kind, c.scopeMode, c.periodStart, c.periodEnd,
          c.status === 'reverted' ? 'reverted' : 'confirmed',
          c.itemCount || 0, c.myPaid || 0, c.partnerPaid || 0, netReceiver, c.netAmount || 0,
          c.transferTransactionId ?? null, c.accountId ?? null,
          c.snapshot ? JSON.stringify(c.snapshot) : null,
          c.createdAt || Date.now(), c.confirmedAt ?? null,
        ]
      );
    }
  }

  // 14. Inserção: Vínculos de Tags (transaction_tags)
  if (Array.isArray(data.transactionTags) && data.transactionTags.length > 0) {
    const ttStmt = await db.prepareAsync(
      'INSERT OR IGNORE INTO transaction_tags (transaction_id, tag_id) VALUES (?, ?)'
    );
    try {
      for (const tt of data.transactionTags) {
        await ttStmt.executeAsync([tt.transaction_id, tt.tag_id]);
      }
    } finally {
      await ttStmt.finalizeAsync();
    }
  }

  // 15. Inserção: Pagamentos de Faturas (invoice_payments)
  if (Array.isArray(data.invoicePayments) && data.invoicePayments.length > 0) {
    const ipStmt = await db.prepareAsync(
      `INSERT INTO invoice_payments (id, credit_card_id, invoice_id, amount, date, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    try {
      for (const ip of data.invoicePayments) {
        await ipStmt.executeAsync([
          ip.id,
          ip.creditCardId,
          ip.invoiceId,
          ip.amount,
          ip.date,
          ip.note ?? null,
          ip.createdAt || Date.now(),
        ]);
      }
    } finally {
      await ipStmt.finalizeAsync();
    }
  }

  // 16. Inserção: Configurações do App (app_settings)
  if (Array.isArray(data.appSettings) && data.appSettings.length > 0) {
    const setStmt = await db.prepareAsync(
      'INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)'
    );
    try {
      for (const s of data.appSettings) {
        // Backups antigos podem trazer credenciais/pareamento: ignorados
        if (isDeviceOnlySetting(s.key)) continue;
        await setStmt.executeAsync([s.key, s.value]);
      }
    } finally {
      await setStmt.finalizeAsync();
    }
  }

  // 17. Garante o mínimo para o app funcionar (categoria de transferência,
  // tags e contas padrão) quando o backup não traz esses dados
  await seedEssentials(db);
  // Backups de antes da v11 trazem pagamentos de fatura sem o lançamento no Extrato
  await backfillInvoicePaymentTransactions(db);
  await normalizeTransferIcon(db);
  await normalizeLegacyCoupleSettlements(db);
  await normalizeSettlementTitles(db);
  // Backups de antes da v15: acertos mensais viram lotes legacy_month (nunca sobrescreve)
  await backfillLegacyClosures(db);
  // Backups antigos trazem o líquido errado dos acertos mensais (v16)
  await repairLegacySettlementNets(db);
}
