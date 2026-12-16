import type { Institution, Modality } from '../domain/notifications/types';

export type CategoryClassification =
  | 'receita'
  | 'despesa_fixa'
  | 'despesa_variavel';

export type TransactionClassification =
  | CategoryClassification
  | 'transferencia_interna'
  /** Correção manual de saldo: mexe só no saldo da conta, não é receita nem despesa. Valor com sinal. */
  | 'ajuste_saldo'
  /** Pagamento de fatura do cartão (gerado pela Carteira): debita a conta, não é despesa. Excluir desfaz. */
  | 'pagamento_fatura';

export type AccountType = 'checking' | 'voucher' | 'cash' | 'investment';

export type TransferType =
  | 'bank_to_bank'
  | 'bank_to_vault'
  | 'vault_to_bank'
  | 'bank_to_cash'
  | 'cash_to_bank';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  balance: number;
  color: string;
  icon: string;
  isFavorite: boolean;
  isActive: boolean;
  order: number;
  createdAt: number;
  /** v18: emissor, para a captura de notificações achar a conta */
  institution?: Institution;
  /** v18: `conta` (ou vazio) recebe débito e Pix; o Swile tem `voucher` e `total` */
  modality?: Modality;
}

export interface Category {
  id: string;
  name: string;
  classification: CategoryClassification;
  icon: string; // Google Material Icon name
  color: string;
  subcategories: string[];
  favoriteSubcategory?: string; // Subcategoria favorita para preenchimento rápido
  budgetLimit?: number; // Teto de gastos / orçamento mensal opcional (em R$)
  order: number; // Ordem de exibição definida pelo usuário
  /** Conta padrão da categoria: lançamentos nela movimentam o saldo desta conta automaticamente */
  accountId?: string;
  /** Receitas desta categoria entram na renda usada para ponderar o rateio do casal (padrão: sim) */
  includeInCoupleIncome?: boolean;
  /** Categoria inativa: some dos lançamentos e filtros, mas mantém o histórico (padrão: ativa) */
  isActive?: boolean;
}

export type RecurrenceType =
  | 'mensal'
  | 'quinzenal'
  | 'semanal'
  | 'anual'
  | 'personalizada';

export type DurationMode =
  | 'indeterminada' // "Até que eu encerre" / contínua
  | 'meses' // Prazo definido (ex: 6 meses, 12 parcelas)
  | 'data_fim'; // Até uma data final específica (ex: 2026-12)

export interface FixedExpense {
  id: string;
  title: string;
  amount: number;
  categoryId: string;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  subcategory?: string;
  paymentMethodId?: string;
  paymentMethodName?: string;
  recurrence: RecurrenceType;
  customIntervalMonths?: number; // Para recorrência personalizada (a cada X meses)
  dueDay: number; // Dia de vencimento/cobrança no mês (1 a 31)
  durationMode: DurationMode;
  durationMonths?: number; // Quantidade de meses para duração definida
  endDate?: string; // "YYYY-MM" para data limite
  startDate: string; // "YYYY-MM"
  active: boolean; // Se a despesa fixa está ativa ou pausada
  createdAt: number;
}

export interface PaymentMethod {
  id: string;
  name: string;
  icon: string; // Ionicons icon name
  color: string;
  isFavorite: boolean;
  order: number;
  accountId?: string; // Vínculo 1-toque com Conta/Carteira
}

export interface Transaction {
  id: string;
  title: string;
  description?: string;
  amount: number;
  date: string; // "YYYY-MM-DD" ou "YYYY-MM-DDTHH:mm"
  classification: TransactionClassification;
  categoryId: string;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  subcategory?: string;
  paymentMethodId?: string;
  paymentMethodName?: string;
  creditCardId?: string;
  accountId?: string;
  destinationAccountId?: string;
  savingsGoalId?: string;
  transferType?: TransferType;
  isShared?: boolean;
  paidBy?: 'me' | 'partner';
  customMyWeightPct?: number; // Porcentagem do usuário para esta despesa (ex: 60.00 ou 50.00)
  customPartnerWeightPct?: number; // Porcentagem do parceiro para esta despesa (ex: 40.00 ou 50.00)
  settlementId?: string;
  /** Fechamento do mês (v15): editar só mostra aviso */
  closureId?: string;
  isFixed?: boolean;
  fixedExpenseId?: string;
  importHash?: string;
  /** Id na origem (FITID do OFX, comprovante…), para o motor de casamento. */
  externalId?: string;
  receiptUri?: string;
  installmentGroupId?: string;
  installmentNumber?: number;
  totalInstallments?: number;
  tags?: string[];
  createdAt: number;
}

export interface CategoryExpense {
  name: string;
  amount: number;
  color: string;
  icon: string;
  percentage: number;
  legendFontColor: string;
  legendFontSize: number;
  budgetLimit?: number;
  budgetUsagePercent?: number;
}

export interface CategoryBudgetInfo {
  category: Category;
  spent: number;
  limit: number;
  usagePercent: number;
}

export interface MonthlySummary {
  totalIncome: number;
  totalExpense: number;
  fixedExpense: number;
  variableExpense: number;
  netBalance: number;
  monthKey: string; // "YYYY-MM"
  projectedEndBalance: number; // Saldo projetado para o fim do mês
  previousMonthExpense: number; // Despesa total do mês anterior
  expenseChangePercentage: number; // Comparativo com o mês anterior (% de aumento ou redução)
}

export interface CreditCard {
  id: string;
  name: string; // "Nubank", "C6", etc.
  lastDigits?: string; // Last 4 digits for display
  limit: number; // Total credit limit
  closingDay: number; // Day of month the invoice closes (1-31)
  dueDay: number; // Day of month payment is due (1-31)
  color: string; // Card color for UI
  icon: string; // Ionicons icon name
  accountId?: string; // Conta bancária debitada no pagamento da fatura
  isActive: boolean;
  createdAt: number;
  /** v18: emissor, para a notificação de compra no crédito achar o cartão */
  institution?: Institution;
}

// IMPORTANT: Credit card spending deducts from real balance immediately.
// Invoice = visualization of what was spent on the card in a billing period.
// Invoice payment = explicit "pagamento de fatura" transaction that records WHEN you paid.
export interface CreditCardInvoice {
  id: string;
  creditCardId: string;
  periodStart: string; // 'YYYY-MM-DD' — first day after last closing
  periodEnd: string; // 'YYYY-MM-DD' — closing day of this period
  dueDate: string; // 'YYYY-MM-DD' — when payment is due
  totalAmount: number; // Sum of all transactions in period
  paidAmount: number; // How much has been paid (can be partial)
  status: 'open' | 'closed' | 'paid' | 'partial';
  createdAt: number;
}

// Invoice payment record (mid-period payments supported)
export interface InvoicePayment {
  id: string;
  creditCardId: string;
  invoiceId: string;
  amount: number;
  date: string; // 'YYYY-MM-DD'
  note?: string;
  createdAt: number;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number; // Manually tracked deposits
  targetDate?: string; // 'YYYY-MM-DD' optional
  color: string;
  icon: string;
  accountId?: string; // Conta bancária atrelada à caixinha
  yieldLabel?: string; // Ex: "100% do CDI"
  /** Aporte programado (v20): valor fixo por mês, dia (1–31) e conta de origem */
  autoAmount?: number;
  autoDay?: number;
  autoAccountId?: string;
  /** Provisão de despesa anual (v21): a fixa que esta caixinha junta dinheiro para pagar */
  provisionFixedId?: string;
  isCompleted: boolean;
  createdAt: number;
}

/**
 * Meta compartilhada do casal (A Dois). Cada aparelho registra só os próprios
 * aportes (`myContributed`); o do outro chega pela sincronização (`partnerContributed`).
 * Nome, alvo e prazo seguem a edição mais recente (`updatedAt`) de qualquer um dos dois.
 */
export interface CoupleGoal {
  id: string;
  name: string;
  targetAmount: number;
  targetDate?: string; // "YYYY-MM-DD"
  icon: string;
  color: string;
  myContributed: number;
  partnerContributed: number;
  createdAt: number;
  /** Última edição de nome/alvo/prazo/exclusão (não muda com aportes) */
  updatedAt: number;
  isDeleted: boolean;
}

export interface CoupleSettlement {
  id: string;
  monthKey: string; // "YYYY-MM"
  myCalculatedIncome: number;
  myOverrideIncome?: number;
  partnerIncome: number;
  myWeightPct: number;
  partnerWeightPct: number;
  isManualWeight: boolean;
  myPaidTotal: number;
  partnerPaidTotal: number;
  netReceiver?: 'me' | 'partner' | 'none';
  netSettlementAmount: number;
  status: 'open' | 'settled';
  settlementTransactionId?: string;
  settledAt?: number;
  updatedAt: number;
}

export interface SharedExpenseSummary {
  settlement: CoupleSettlement;
  sharedTransactions: Transaction[];
  totalShared: number;
  myPaid: number;
  partnerPaid: number;
  myFairShare: number;
  partnerFairShare: number;
  netReceiver: 'me' | 'partner' | 'none';
  netAmount: number;
}

export interface MonthlyHistoryItem {
  monthKey: string; // "YYYY-MM"
  monthLabel: string; // "Jan", "Fev", etc.
  income: number;
  expense: number;
  net: number;
}

export interface PaymentMethodExpense {
  name: string;
  amount: number;
  percentage: number;
  transactionCount: number;
  color?: string;
  icon?: string;
}

export interface DailySpendingTrend {
  averageDailyExpense: number;
  daysElapsed: number;
  daysRemaining: number;
  projectedMonthlyExpense: number;
  savingsRate: number; // Porcentagem de economia do mês
  healthScore: 'excelente' | 'saudavel' | 'atencao' | 'deficit';
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  icon: string;
  createdAt: number;
  usageCount?: number;
  totalAmount?: number;
}

export interface CategoryRule {
  id: string;
  pattern: string;
  categoryId: string;
  categoryName: string;
  subcategory?: string;
  paymentMethodId?: string;
  paymentMethodName?: string;
  matchCount: number;
  lastUsedAt: number;
}

export interface UserAchievement {
  id: string;
  badgeKey: string;
  title: string;
  description: string;
  icon: string;
  category: 'streak' | 'savings' | 'organization';
  progress: number;
  target: number;
  unlockedAt?: number;
  createdAt: number;
}

export interface ScheduledItem {
  id: string;
  title: string;
  amount: number;
  type: 'income' | 'fixed_expense' | 'credit_card_invoice';
  isPaidOrLaunched: boolean;
  /** Vencimento de conta fixa ainda não lançado: dá para lançar pelo Calendário */
  fixedExpenseId?: string;
  /** Lançamento real: tocar no item abre a edição */
  transactionId?: string;
  dueDate: string; // YYYY-MM-DD
  color?: string;
  icon?: string;
}

export interface CashFlowCalendarDay {
  date: string; // YYYY-MM-DD
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  items: ScheduledItem[];
  totalScheduledExpense: number;
  totalScheduledIncome: number;
  projectedEndDayBalance: number;
}

export type DashboardPeriodPreset =
  | 'this_month'
  | 'last_7_days'
  | 'last_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'this_year'
  | 'all_time'
  | 'specific_month'
  | 'custom';

export interface DashboardPeriodFilter {
  preset: DashboardPeriodPreset;
  monthKey?: string; // Preenchido para 'this_month', 'last_month', 'specific_month'
  startDate: string; // "YYYY-MM-DD"
  endDate: string; // "YYYY-MM-DD"
  label: string; // Rótulo legível exibido no filtro e nos gráficos
}

export interface FinancialInsight {
  id: string;
  type: 'warning' | 'success' | 'info' | 'anomaly';
  title: string;
  message: string;
  icon: string;
  color: string;
}

export interface DailySafeBudgetInfo {
  dailySafeSpend: number;
  remainingBudget: number;
  daysRemaining: number;
  essentialsSpent: number;
  wantsSpent: number;
  savingsAmount: number;
  totalIncome: number;
  essentialsPct: number;
  wantsPct: number;
  savingsPct: number;
}

export interface NotificationPreferences {
  dueDateRemindersEnabled: boolean;
  fixedExpenseRemindersEnabled: boolean;
  dailyReminderEnabled: boolean;
  reminderDaysBefore: number;
  /** Alerta de teto do orçamento a 80% e 100% (padrão: ligado) */
  budgetAlertsEnabled: boolean;
}

export interface UserProfile {
  name: string;
  email: string;
}
