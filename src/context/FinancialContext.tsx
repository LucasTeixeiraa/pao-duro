import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  exportDatabaseToBackupJSON,
  replaceDatabaseDataFromBackup,
  type BackupPayloadData,
} from '../db/backupRestore';
import { useDatabase } from '../db/DatabaseContext';
import type { SubcategoryRename } from '../db/repositories/CategoryRepository';
import { resetDatabaseToDefaults } from '../db/reset';
import { projectEndBalanceForSplitView } from '../domain/projection';
import { resolveProvisionedGoals } from '../domain/savings/annualProvision';
import { SharedExpenseRepository } from '../db/repositories/SharedExpenseRepository';
import type { SplitRuleInput } from '../db/repositories/SplitRuleRepository';
import type {
  StatementImportDefaults,
  StatementImportResult,
} from '../db/repositories/StatementImportRepository';
import type { CoupleSplitRule } from '../domain/splitRules';
import type {
  Closure,
  ClosureDivergence,
  ClosureScope,
  MonthCloseSummary,
  SettlementPreview,
} from '../domain/closures';
import { TransactionRepository } from '../db/repositories/TransactionRepository';
import {
  Account,
  CashFlowCalendarDay,
  Category,
  CategoryBudgetInfo,
  CategoryExpense,
  CategoryRule,
  CoupleSettlement,
  CreditCard,
  CreditCardInvoice,
  DailySafeBudgetInfo,
  DailySpendingTrend,
  DashboardPeriodFilter,
  DashboardPeriodPreset,
  FinancialInsight,
  FixedExpense,
  InvoicePayment,
  MonthlyHistoryItem,
  MonthlySummary,
  NotificationPreferences,
  PaymentMethod,
  PaymentMethodExpense,
  SavingsGoal,
  ScheduledItem,
  SharedExpenseSummary,
  Tag,
  Transaction,
  TransferType,
  UserAchievement,
  UserProfile,
} from '../types';
import { ParsedBankTransaction } from '../utils/bankStatementParser';
import { getCardInvoiceState } from '../utils/billing';
import {
  addMonthsToDateString,
  getCurrentMonthKey,
  getDaysLeftInMonth,
  getPreviousEquivalentPeriod,
  getTodayDateString,
  resolveDashboardPeriod,
} from '../utils/formatters';
import { colors } from '../theme/colors';
import { isExpenseClassification } from '../utils/classification';
import { fromCents, roundTo2Decimals, toCents } from '../utils/currencyMath';
import {
  getFixedExpenseDueDates,
  getLaunchedFixedDates,
  getPendingFixedTotalInMonth,
  isDueDateLaunched,
} from '../utils/recurrence';
import {
  useAccountsAndVaultsDomain,
  useCardsAndInvoicesDomain,
  useCategoriesAndFixedDomain,
  useSharedExpensesDomain,
  useTransactionsDomain,
} from './domains';

/** Parte do usuário em um lançamento, em centavos (rateado usa o percentual próprio ou o do mês). */
function myShareCents(tx: Transaction, monthMyWeightPct: number): number {
  const cents = toCents(tx.amount);
  if (!tx.isShared) return cents;
  const pct = Math.max(0, Math.min(100, tx.customMyWeightPct ?? monthMyWeightPct));
  return Math.round(cents * (pct / 100));
}

export interface FinancialContextData {
  isLoading: boolean;
  categories: Category[];
  transactions: Transaction[];
  transactionsVersion: number;
  paymentMethods: PaymentMethod[];
  fixedExpenses: FixedExpense[];
  isPrivacyMode: boolean;
  togglePrivacyMode: () => Promise<void>;

  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  availableMonths: string[];

  dashboardPeriod: DashboardPeriodFilter;
  setDashboardPeriodPreset: (
    preset: DashboardPeriodPreset,
    options?: { monthKey?: string; startDate?: string; endDate?: string }
  ) => void;

  addTransaction: (data: Omit<Transaction, 'id' | 'createdAt'>) => Promise<Transaction>;
  addInstallmentTransactions: (
    baseData: Omit<Transaction, 'id' | 'createdAt'>,
    installmentsCount: number
  ) => Promise<Transaction[]>;
  updateTransaction: (transaction: Transaction) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  deleteInstallmentGroup: (groupId: string) => Promise<void>;
  fetchPaginatedTransactions: (options: {
    limit?: number;
    offset?: number;
    startDate?: string;
    endDate?: string;
    classification?: Transaction['classification'];
    categoryId?: string;
    accountId?: string;
    onlyShared?: boolean;
    searchQuery?: string;
  }) => Promise<{
    items: Transaction[];
    totalCount: number;
    hasMore: boolean;
    incomeTotal: number;
    expenseTotal: number;
  }>;

  /** Todas as categorias do usuário, inclusive as inativas (tela de Categorias). `categories` traz só as ativas. */
  allCategories: Category[];
  addCategory: (category: Omit<Category, 'id' | 'order'>) => Promise<Category>;
  /** `renames` leva o histórico das subcategorias renomeadas junto (lançamentos, fixas, regras). */
  updateCategory: (category: Category, renames?: SubcategoryRename[]) => Promise<void>;
  /** Compatibilidade: categorias não são excluídas, isto inativa. */
  deleteCategory: (id: string) => Promise<void>;
  setCategoryActive: (id: string, active: boolean) => Promise<void>;
  countCategoryTransactions: (id: string) => Promise<number>;
  /** Mescla origem em destino (receita com receita, despesas entre si); devolve quantos lançamentos migraram */
  mergeCategories: (sourceId: string, targetId: string) => Promise<number>;
  /** Troca a posição de duas categorias vizinhas na lista visível. */
  moveCategory: (categoryId: string, targetCategoryId: string) => Promise<void>;
  reorderCategories: (fromIndex: number, toIndex: number) => Promise<void>;
  reorderSubcategories: (
    categoryId: string,
    fromIndex: number,
    toIndex: number
  ) => Promise<void>;
  setFavoriteSubcategory: (categoryId: string, subcategory: string) => Promise<void>;

  addPaymentMethod: (method: Omit<PaymentMethod, 'id' | 'order'>) => Promise<PaymentMethod>;
  updatePaymentMethod: (method: PaymentMethod) => Promise<void>;
  deletePaymentMethod: (id: string) => Promise<void>;
  reorderPaymentMethods: (fromIndex: number, toIndex: number) => Promise<void>;
  setFavoritePaymentMethod: (id: string) => Promise<void>;

  addFixedExpense: (expense: Omit<FixedExpense, 'id' | 'createdAt'>) => Promise<FixedExpense>;
  updateFixedExpense: (expense: FixedExpense) => Promise<void>;
  deleteFixedExpense: (id: string) => Promise<void>;
  toggleFixedExpenseActive: (id: string) => Promise<void>;

  accounts: Account[];
  activeAccounts: Account[];
  addAccount: (account: Omit<Account, 'id' | 'createdAt'> & { id?: string }) => Promise<Account>;
  updateAccount: (account: Account) => Promise<void>;
  countAccountLinks: (id: string) => Promise<{
    transactions: number;
    categories: number;
    paymentMethods: number;
    cards: number;
    vaults: number;
  }>;
  deleteAccount: (id: string) => Promise<void>;
  adjustAccountBalance: (
    accountId: string,
    newBalance: number,
    notes?: string,
    createTransaction?: boolean
  ) => Promise<void>;
  transferBetweenAccounts: (params: {
    fromAccountId: string;
    toAccountId?: string;
    toSavingsGoalId?: string;
    amount: number;
    transferType: TransferType;
    date?: string;
    note?: string;
  }) => Promise<Transaction>;

  creditCards: CreditCard[];
  invoicePayments: InvoicePayment[];
  addCreditCard: (card: Omit<CreditCard, 'id' | 'createdAt'>) => Promise<CreditCard>;
  updateCreditCard: (card: CreditCard) => Promise<void>;
  deleteCreditCard: (id: string) => Promise<void>;
  getCardInvoices: (cardId: string) => Promise<CreditCardInvoice[]>;
  getCurrentCardInvoice: (cardId: string) => Promise<CreditCardInvoice | null>;
  payCardInvoice: (
    payment: Omit<InvoicePayment, 'id' | 'createdAt'> & {
      accountId?: string;
      invoiceMeta?: {
        periodStart: string;
        periodEnd: string;
        dueDate: string;
        totalAmount: number;
      };
    }
  ) => Promise<InvoicePayment>;

  savingsGoals: SavingsGoal[];
  addSavingsGoal: (goal: Omit<SavingsGoal, 'id' | 'createdAt'>) => Promise<SavingsGoal>;
  updateSavingsGoal: (goal: SavingsGoal) => Promise<void>;
  deleteSavingsGoal: (id: string) => Promise<void>;
  depositSavingsGoal: (id: string, amount: number) => Promise<void>;

  userProfile: UserProfile;
  updateUserProfile: (profile: UserProfile) => Promise<void>;
  notificationPrefs: NotificationPreferences;
  updateNotificationPrefs: (prefs: NotificationPreferences) => Promise<void>;

  exportBackupJSON: () => Promise<string>;
  importBackupJSON: (jsonString: string) => Promise<{ success: boolean; error?: string }>;
  resetToDefaults: () => Promise<void>;
  reloadAllData: () => Promise<void>;

  tags: Tag[];
  addTag: (name: string, color?: string, icon?: string) => Promise<Tag>;
  deleteTag: (id: string) => Promise<void>;
  getTransactionTags: (txId: string) => Promise<string[]>;
  tagExpenses: { tag: Tag; amount: number; count: number }[];

  categoryRules: CategoryRule[];
  suggestCategoryForTitle: (title: string) => Promise<CategoryRule | null>;

  achievements: UserAchievement[];
  activeStreakDays: number;
  refreshAchievements: () => Promise<UserAchievement[]>;

  importBankTransactions: (
    items: ParsedBankTransaction[],
    defaults: StatementImportDefaults
  ) => Promise<StatementImportResult>;

  cashFlowDays: CashFlowCalendarDay[];

  selectedMonthSummary: MonthlySummary;
  currentMonthSummary: MonthlySummary;
  selectedMonthTransactions: Transaction[];
  selectedMonthCategoryExpenses: CategoryExpense[];
  categoryBudgets: CategoryBudgetInfo[];
  monthlyHistory: MonthlyHistoryItem[];
  paymentMethodExpenses: PaymentMethodExpense[];
  dailySpendingTrend: DailySpendingTrend;

  sharedSummary: SharedExpenseSummary | null;
  dashboardCostMode: 'cash' | 'real_cost';
  setDashboardCostMode: (mode: 'cash' | 'real_cost') => void;
  /** Há conta compartilhada ativa (dois apps pareados)? Sem ela, não existe rateio. */
  isSharedAccountActive: boolean;
  /** Relê o estado do pareamento (chamar após parear ou desparear). */
  refreshSharedAccountStatus: () => Promise<boolean>;
  /** Percentuais sugeridos, ponderados pela renda, para pré-preencher um lançamento rateado. */
  getSplitDefaults: (monthKey?: string) => Promise<{
    myWeightPct: number;
    partnerWeightPct: number;
    myIncome: number;
    partnerIncome: number;
    isManualWeight: boolean;
  }>;
  loadSharedSummary: (monthKey?: string) => Promise<SharedExpenseSummary>;
  /** Regras "sempre do casal" por categoria/subcategoria (A Dois › Regras de divisão). */
  splitRules: CoupleSplitRule[];
  saveSplitRule: (input: SplitRuleInput) => Promise<CoupleSplitRule>;
  deleteSplitRule: (id: string) => Promise<void>;
  /** Lotes de fechamento (v15): acertos do casal e fechamentos do mês, em ordem de confirmação. */
  closures: Closure[];
  /** Conflitos entre acertos dos dois aparelhos (o primeiro confirmado vence) */
  closureDivergences: ClosureDivergence[];
  reloadClosures: () => Promise<Closure[]>;
  /** Despesas divididas ainda fora de qualquer acerto (todas as datas) */
  getOpenSharedTransactions: () => Promise<Transaction[]>;
  confirmCoupleClosure: (input: {
    scope: ClosureScope;
    preview: SettlementPreview;
    accountId?: string;
    date: string;
    note?: string;
  }) => Promise<Closure>;
  revertClosure: (id: string) => Promise<void>;
  /** Lança aqui o meu lado de um acerto confirmado pela outra pessoa */
  registerMyClosureSide: (id: string, input: { accountId: string; date: string }) => Promise<Closure>;
  unregisterMyClosureSide: (id: string) => Promise<void>;
  confirmMonthClose: (input: { monthKey: string; summary: MonthCloseSummary }) => Promise<Closure>;
  updateCoupleSettlement: (
    monthKey: string,
    params: {
      myOverrideIncome?: number | null;
      partnerIncome?: number;
      myWeightPct?: number;
      partnerWeightPct?: number;
      isManualWeight?: boolean;
    }
  ) => Promise<CoupleSettlement>;
  settleCoupleMonth: (
    monthKey: string,
    accountId: string,
    options?: { date?: string; note?: string }
  ) => Promise<{ settlement: CoupleSettlement; transaction: Transaction | null }>;
  reopenCoupleMonth: (monthKey: string) => Promise<CoupleSettlement>;

  financialInsights: FinancialInsight[];
  dailySafeBudget: DailySafeBudgetInfo;
}

const FinancialContext = createContext<FinancialContextData>({} as FinancialContextData);

const emptySummary = (monthKey: string): MonthlySummary => ({
  totalIncome: 0,
  totalExpense: 0,
  fixedExpense: 0,
  variableExpense: 0,
  netBalance: 0,
  monthKey,
  projectedEndBalance: 0,
  previousMonthExpense: 0,
  expenseChangePercentage: 0,
});

export const FinancialProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { db, isReady } = useDatabase();
  const [isLoading, setIsLoading] = useState(true);
  // Primeira carga das análises (resumos do mês): até lá as telas mostram placeholders
  const [analyticsReady, setAnalyticsReady] = useState(false);

  const [dashboardPeriod, setDashboardPeriod] = useState<DashboardPeriodFilter>(() =>
    resolveDashboardPeriod('this_month')
  );
  const [selectedMonth, setSelectedMonthState] = useState<string>(() => getCurrentMonthKey());

  const [sqlSelectedSummary, setSqlSelectedSummary] = useState<MonthlySummary>(() =>
    emptySummary(getCurrentMonthKey())
  );
  const [sqlCurrentSummary, setSqlCurrentSummary] = useState<MonthlySummary>(() =>
    emptySummary(getCurrentMonthKey())
  );

  const [monthlyHistory, setMonthlyHistory] = useState<MonthlyHistoryItem[]>([]);
  const [paymentMethodExpenses, setPaymentMethodExpenses] = useState<PaymentMethodExpense[]>([]);
  const [periodCategoryExpenses, setPeriodCategoryExpenses] = useState<CategoryExpense[]>([]);
  const [historicalCategoryAvgs, setHistoricalCategoryAvgs] = useState<Map<string, number>>(
    new Map()
  );

  // Depois de cada mudança, recarrega o que depende dela (saldos, faturas, análises).
  // É uma ref porque os domínios nascem antes das funções de recarga que ela usa.
  const refreshAfterMutationRef = useRef<(options: { transactions: boolean }) => Promise<void>>(
    async () => {}
  );
  const refreshBalancesAndAnalytics = useCallback(
    () => refreshAfterMutationRef.current({ transactions: false }),
    []
  );
  const refreshEverything = useCallback(
    () => refreshAfterMutationRef.current({ transactions: true }),
    []
  );
  // Funções estáveis: só mudam quando o período muda (evita recarregar tudo a cada render)
  const getDashboardPeriod = useCallback(() => dashboardPeriod, [dashboardPeriod]);
  const getActiveMonthKey = useCallback(
    () => dashboardPeriod.monthKey || getCurrentMonthKey(),
    [dashboardPeriod.monthKey]
  );

  // Inicializa os domínios especializados
  const categoriesDomain = useCategoriesAndFixedDomain(db, refreshEverything);
  const accountsDomain = useAccountsAndVaultsDomain(db, refreshEverything);
  const cardsDomain = useCardsAndInvoicesDomain(db, refreshEverything);
  const sharedDomain = useSharedExpensesDomain(db, getActiveMonthKey, refreshEverything);
  // Lançamentos já atualizam a própria lista: só saldos e análises precisam recarregar
  const transactionsDomain = useTransactionsDomain(db, getDashboardPeriod, refreshBalancesAndAnalytics);

  // Referências estáveis (useCallback/setState nos domínios), seguras nas listas de dependências.
  // Os objetos dos domínios mudam a cada render e não podem entrar nelas.
  const { reloadCategoriesAndFixed, updateNotificationPrefs: updateDomainNotificationPrefs } =
    categoriesDomain;
  const { reloadAccountsAndGoals } = accountsDomain;
  const { reloadCardsAndPayments } = cardsDomain;
  const { reloadTransactionsAndRules, setPeriodTransactions } = transactionsDomain;
  const { setSharedSummary, refreshSharedAccountStatus, reloadSplitRules, reloadClosures } = sharedDomain;

  const setDashboardPeriodPreset = useCallback(
    (
      preset: DashboardPeriodPreset,
      options?: { monthKey?: string; startDate?: string; endDate?: string }
    ) => {
      const nextFilter = resolveDashboardPeriod(preset, options);
      setDashboardPeriod(nextFilter);
      if (nextFilter.monthKey) {
        setSelectedMonthState(nextFilter.monthKey);
      }
    },
    []
  );

  const setSelectedMonth = useCallback(
    (month: string) => {
      setSelectedMonthState(month);
      // Mês inteiro (1º ao último dia); o mês atual mantém o preset "Este Mês"
      const thisMonth = resolveDashboardPeriod('this_month');
      setDashboardPeriod(
        thisMonth.monthKey === month
          ? thisMonth
          : resolveDashboardPeriod('specific_month', { monthKey: month })
      );
    },
    []
  );

  const fetchRangeSummary = useCallback(
    async (period: DashboardPeriodFilter): Promise<MonthlySummary> => {
      const refMonthKey = period.monthKey || period.endDate.slice(0, 7);
      if (!db) return emptySummary(refMonthKey);

      const prevRange = getPreviousEquivalentPeriod(period);
      const [summary, prevSummary] = await Promise.all([
        TransactionRepository.getSummaryByRange(db, period.startDate, period.endDate),
        prevRange
          ? TransactionRepository.getSummaryByRange(db, prevRange.startDate, prevRange.endDate)
          : Promise.resolve({ totalIncome: 0, fixedExpense: 0, variableExpense: 0, totalExpense: 0, netBalance: 0 }),
      ]);

      const previousMonthExpense = prevSummary.totalExpense;
      let expenseChangePercentage = 0;
      if (previousMonthExpense > 0) {
        expenseChangePercentage =
          ((summary.totalExpense - previousMonthExpense) / previousMonthExpense) * 100;
      }

      // Cobranças do mês ainda não lançadas, pela frequência real de cada despesa fixa
      const unlaunchedFixedAmount = period.monthKey
        ? getPendingFixedTotalInMonth(
            categoriesDomain.fixedExpenses,
            period.monthKey,
            await TransactionRepository.getByRange(db, period.startDate, period.endDate)
          )
        : 0;

      const projectedEndBalance = summary.netBalance - unlaunchedFixedAmount;

      return {
        totalIncome: summary.totalIncome,
        totalExpense: summary.totalExpense,
        fixedExpense: summary.fixedExpense,
        variableExpense: summary.variableExpense,
        netBalance: summary.netBalance,
        monthKey: refMonthKey,
        projectedEndBalance,
        previousMonthExpense,
        expenseChangePercentage,
      };
    },
    [db, categoriesDomain.fixedExpenses]
  );

  // Guarda de requisição: uma resposta antiga nunca sobrescreve uma mais nova
  const analyticsRequestId = useRef(0);

  const reloadAnalytics = useCallback(async () => {
    if (!db || !isReady) return;
    const requestId = ++analyticsRequestId.current;
    const isStale = () => requestId !== analyticsRequestId.current;
    try {
      const currentMonthPeriod = resolveDashboardPeriod('this_month');
      const isCurrentMonthSingle =
        dashboardPeriod.preset === 'this_month' ||
        (dashboardPeriod.monthKey !== undefined &&
          dashboardPeriod.monthKey === currentMonthPeriod.monthKey);

      const threeMonthsAgoDate = addMonthsToDateString(`${currentMonthPeriod.monthKey}-01`, -3);
      const curMonthStart = `${currentMonthPeriod.monthKey}-01`;

      const historyPromise = dashboardPeriod.monthKey
        ? TransactionRepository.getMonthlyHistory(db, dashboardPeriod.monthKey, 6)
        : TransactionRepository.getMonthlyHistoryByRange(db, dashboardPeriod.startDate, dashboardPeriod.endDate);

      const [selectedSum, currentSum, rangeTxs, catExpenses, pmExpenses, history, histAvgs] =
        await Promise.all([
          fetchRangeSummary(dashboardPeriod),
          isCurrentMonthSingle ? Promise.resolve(null) : fetchRangeSummary(currentMonthPeriod),
          TransactionRepository.getByRange(db, dashboardPeriod.startDate, dashboardPeriod.endDate),
          TransactionRepository.getCategoryExpensesByRange(db, dashboardPeriod.startDate, dashboardPeriod.endDate),
          TransactionRepository.getExpensesByPaymentMethodRange(db, dashboardPeriod.startDate, dashboardPeriod.endDate),
          historyPromise,
          TransactionRepository.getHistoricalCategoryAverages(db, threeMonthsAgoDate, curMonthStart),
        ]);
      if (isStale()) return;

      setSqlSelectedSummary(selectedSum);
      setSqlCurrentSummary(currentSum ?? selectedSum);
      setPeriodTransactions(rangeTxs);
      setPeriodCategoryExpenses(catExpenses);
      setMonthlyHistory(history);
      setHistoricalCategoryAvgs(histAvgs);

      const activeMonthKey = dashboardPeriod.monthKey || getCurrentMonthKey();
      void SharedExpenseRepository.getSharedSummary(db, activeMonthKey).then((cs) => {
        if (!isStale()) setSharedSummary(cs);
      });

      const enrichedPM = pmExpenses.map((pme) => {
        const matched = categoriesDomain.paymentMethods.find(
          (pm) => pm.name.toLowerCase() === pme.name.toLowerCase()
        );
        return {
          ...pme,
          color: matched?.color || colors.categories.housing,
          icon: matched?.icon || 'card-outline',
        };
      });
      setPaymentMethodExpenses(enrichedPM);
    } catch (err) {
      if (!isStale()) console.error('Erro ao recarregar analytics:', err);
    } finally {
      if (!isStale()) setAnalyticsReady(true);
    }
  }, [
    db,
    isReady,
    dashboardPeriod,
    fetchRangeSummary,
    categoriesDomain.paymentMethods,
    setSharedSummary,
    setPeriodTransactions,
  ]);


  const reloadAllData = useCallback(async () => {
    if (!db) return;
    try {
      await Promise.all([
        reloadCategoriesAndFixed(),
        reloadAccountsAndGoals(),
        reloadCardsAndPayments(),
        reloadTransactionsAndRules(),
        refreshSharedAccountStatus(),
        reloadSplitRules(),
        reloadClosures(),
      ]);
      await reloadAnalytics();
    } catch (err) {
      console.error('Erro ao recarregar todos os dados:', err);
    } finally {
      setIsLoading(false);
    }
  }, [
    db,
    reloadCategoriesAndFixed,
    reloadAccountsAndGoals,
    reloadCardsAndPayments,
    reloadTransactionsAndRules,
    refreshSharedAccountStatus,
    reloadSplitRules,
    reloadClosures,
    reloadAnalytics,
  ]);

  // Recarga pós-mutação: saldos, faturas, status do casal, análises (e a lista, se pedido)
  useEffect(() => {
    refreshAfterMutationRef.current = async ({ transactions }) => {
      try {
        await Promise.all([
          reloadAccountsAndGoals(),
          reloadCardsAndPayments(),
          refreshSharedAccountStatus(),
          // Mesclar categorias move as regras de divisão
          reloadSplitRules(),
          // Sync e edições podem trazer/desfazer lotes
          reloadClosures(),
          transactions ? reloadTransactionsAndRules() : Promise.resolve(),
        ]);
        await reloadAnalytics();
      } catch (err) {
        console.error('Erro ao atualizar dados após a alteração:', err);
      }
    };
  });

  // Carga inicial dos dados base (uma vez com o banco pronto; de novo só se o período mudar)
  useEffect(() => {
    let isMounted = true;
    if (!isReady || !db) return;

    const initializeData = async () => {
      try {
        await Promise.all([
          reloadCategoriesAndFixed(),
          reloadAccountsAndGoals(),
          reloadCardsAndPayments(),
          reloadTransactionsAndRules(),
          refreshSharedAccountStatus(),
          reloadSplitRules(),
          reloadClosures(),
        ]);
      } catch (err) {
        console.error('Erro ao inicializar dados:', err);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void initializeData();

    return () => {
      isMounted = false;
    };
  }, [
    isReady,
    db,
    reloadCategoriesAndFixed,
    reloadAccountsAndGoals,
    reloadCardsAndPayments,
    reloadTransactionsAndRules,
    refreshSharedAccountStatus,
    reloadSplitRules,
    reloadClosures,
  ]);

  // Análises: recalculam quando o período, as despesas fixas ou as formas de pagamento mudam
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve(); // o estado só muda depois das consultas, fora do corpo do efeito
      if (!cancelled) await reloadAnalytics();
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [reloadAnalytics]);

  // Visão Caixa vs Custo Real ("Sua Parte").
  // Só existe com conta compartilhada ativa. Cada lançamento rateado usa o seu
  // próprio percentual, se editado; senão o peso do mês ponderado pela renda.
  const splitViewActive =
    sharedDomain.isSharedAccountActive &&
    sharedDomain.dashboardCostMode === 'real_cost' &&
    !!sharedDomain.sharedSummary;
  const monthMyWeightPct = sharedDomain.sharedSummary?.settlement.myWeightPct ?? 100;

  const activeSelectedSummary = useMemo<MonthlySummary>(() => {
    if (!splitViewActive) {
      return sqlSelectedSummary;
    }

    let fixedCents = 0;
    let varCents = 0;
    for (const tx of transactionsDomain.periodTransactions) {
      if (!isExpenseClassification(tx.classification)) continue;
      const cents = myShareCents(tx, monthMyWeightPct);
      if (tx.classification === 'despesa_fixa') {
        fixedCents += cents;
      } else {
        varCents += cents;
      }
    }

    const fixedExp = fromCents(fixedCents);
    const varExp = fromCents(varCents);
    const totalExpense = fromCents(fixedCents + varCents);
    const netBalance = roundTo2Decimals(sqlSelectedSummary.totalIncome - totalExpense);
    const projectedEndBalance = projectEndBalanceForSplitView(sqlSelectedSummary, netBalance);

    return {
      ...sqlSelectedSummary,
      fixedExpense: fixedExp,
      variableExpense: varExp,
      totalExpense,
      netBalance,
      projectedEndBalance,
    };
  }, [splitViewActive, monthMyWeightPct, sqlSelectedSummary, transactionsDomain.periodTransactions]);

  const activeSelectedCategoryExpenses = useMemo<CategoryExpense[]>(() => {
    if (!splitViewActive) {
      return periodCategoryExpenses;
    }

    const catMap = new Map<string, { name: string; color: string; icon: string; cents: number }>();
    for (const tx of transactionsDomain.periodTransactions) {
      if (!isExpenseClassification(tx.classification)) continue;
      const cents = myShareCents(tx, monthMyWeightPct);
      const existing = catMap.get(tx.categoryName);
      if (existing) {
        existing.cents += cents;
      } else {
        catMap.set(tx.categoryName, {
          name: tx.categoryName,
          color: tx.categoryColor || colors.textMuted,
          icon: tx.categoryIcon || 'receipt',
          cents,
        });
      }
    }

    const items = Array.from(catMap.values());
    const totalCents = items.reduce((acc, it) => acc + it.cents, 0);

    return items.map((it) => ({
      name: it.name,
      amount: fromCents(it.cents),
      color: it.color,
      icon: it.icon,
      percentage: totalCents > 0 ? (it.cents / totalCents) * 100 : 0,
      legendFontColor: colors.textSecondary,
      legendFontSize: 12,
    }));
  }, [splitViewActive, monthMyWeightPct, periodCategoryExpenses, transactionsDomain.periodTransactions]);

  const categoryBudgets = useMemo(() => {
    let monthsMultiplier = 1;
    if (!dashboardPeriod.monthKey) {
      if (dashboardPeriod.preset === 'last_3_months') monthsMultiplier = 3;
      else if (dashboardPeriod.preset === 'last_6_months') monthsMultiplier = 6;
      else if (dashboardPeriod.preset === 'this_year') {
        monthsMultiplier = new Date().getMonth() + 1;
      } else if (dashboardPeriod.preset === 'custom') {
        const [sy, sm, sd] = dashboardPeriod.startDate.split('-').map(Number);
        const [ey, em, ed] = dashboardPeriod.endDate.split('-').map(Number);
        const days = Math.max(1, Math.round((new Date(ey, em - 1, ed).getTime() - new Date(sy, sm - 1, sd).getTime()) / 86400000) + 1);
        monthsMultiplier = Math.max(1, Math.round(days / 30));
      }
    }

    const expensesByCategoryId = new Map<string, number>();
    const expensesByCategoryName = new Map<string, number>();

    for (const tx of transactionsDomain.periodTransactions) {
      if (!isExpenseClassification(tx.classification)) continue;
      expensesByCategoryId.set(tx.categoryId, (expensesByCategoryId.get(tx.categoryId) || 0) + tx.amount);
      expensesByCategoryName.set(tx.categoryName, (expensesByCategoryName.get(tx.categoryName) || 0) + tx.amount);
    }

    return categoriesDomain.categories
      .filter((cat) => cat.budgetLimit && cat.budgetLimit > 0)
      .map((cat) => {
        const spent = expensesByCategoryId.get(cat.id) ?? expensesByCategoryName.get(cat.name) ?? 0;
        const limit = (cat.budgetLimit || 1) * monthsMultiplier;
        const usagePercent = Math.min(Math.round((spent / limit) * 100), 999);
        return {
          category: cat,
          spent,
          limit,
          usagePercent,
        };
      });
  }, [dashboardPeriod, transactionsDomain.periodTransactions, categoriesDomain.categories]);

  const dailySpendingTrend = useMemo<DailySpendingTrend>(() => {
    const totalDays = dashboardPeriod.monthKey
      ? new Date(
          parseInt(dashboardPeriod.monthKey.split('-')[0], 10),
          parseInt(dashboardPeriod.monthKey.split('-')[1], 10),
          0
        ).getDate()
      : Math.max(
          1,
          Math.round(
            (new Date(dashboardPeriod.endDate).getTime() - new Date(dashboardPeriod.startDate).getTime()) / 86400000
          ) + 1
        );

    const now = new Date();
    const todayStr = getTodayDateString();
    let daysElapsed = totalDays;
    if (dashboardPeriod.endDate >= todayStr && dashboardPeriod.startDate <= todayStr) {
      daysElapsed = Math.max(1, now.getDate());
    } else if (dashboardPeriod.startDate > todayStr) {
      daysElapsed = 1;
    }
    const daysRemaining = Math.max(0, totalDays - daysElapsed);

    const totalExpense = sqlSelectedSummary.totalExpense;
    const totalIncome = sqlSelectedSummary.totalIncome;
    const netBalance = sqlSelectedSummary.netBalance;

    const averageDailyExpense = daysElapsed > 0 ? totalExpense / daysElapsed : 0;
    const projectedMonthlyExpense = totalExpense + averageDailyExpense * daysRemaining;
    const savingsRate = totalIncome > 0 ? Math.max(((totalIncome - totalExpense) / totalIncome) * 100, 0) : 0;

    let healthScore: 'excelente' | 'saudavel' | 'atencao' | 'deficit' = 'saudavel';
    if (netBalance < 0) healthScore = 'deficit';
    else if (savingsRate >= 30) healthScore = 'excelente';
    else if (savingsRate >= 15) healthScore = 'saudavel';
    else healthScore = 'atencao';

    return {
      averageDailyExpense,
      daysElapsed,
      daysRemaining,
      projectedMonthlyExpense,
      savingsRate,
      healthScore,
    };
  }, [dashboardPeriod, sqlSelectedSummary]);

  const financialInsights = useMemo<FinancialInsight[]>(() => {
    const insights: FinancialInsight[] = [];
    if (dashboardPeriod.monthKey && historicalCategoryAvgs.size > 0) {
      for (const catExp of periodCategoryExpenses) {
        const avg = historicalCategoryAvgs.get(catExp.name);
        if (avg && avg >= 40) {
          const ratio = (catExp.amount - avg) / avg;
          if (ratio >= 0.25) {
            insights.push({
              id: `anomaly-${catExp.name}`,
              type: 'anomaly',
              title: `${catExp.name} acima da média`,
              message: `Você já gastou +${Math.round(ratio * 100)}% em ${catExp.name} comparado à sua média dos últimos 3 meses.`,
              icon: 'trending-up',
              color: colors.warning,
            });
            break;
          }
        }
      }
    }

    if (dailySpendingTrend.savingsRate >= 20) {
      insights.push({
        id: 'savings-good',
        type: 'success',
        title: 'Ritmo de poupança saudável',
        message: `Sua taxa de economia no período está em ${dailySpendingTrend.savingsRate.toFixed(1)}%.`,
        icon: 'sparkles',
        color: colors.primary,
      });
    }

    return insights.slice(0, 3);
  }, [dashboardPeriod.monthKey, historicalCategoryAvgs, periodCategoryExpenses, dailySpendingTrend.savingsRate]);

  const dailySafeBudget = useMemo<DailySafeBudgetInfo>(() => {
    const daysRemaining = getDaysLeftInMonth();

    const currentMonthKey = getCurrentMonthKey();
    const currentMonthTxs = transactionsDomain.transactions.filter(
      (t) => t.date && t.date.startsWith(currentMonthKey)
    );
    const unlaunchedFixed = getPendingFixedTotalInMonth(
      categoriesDomain.fixedExpenses,
      currentMonthKey,
      currentMonthTxs
    );

    const remainingBudget = Math.max(0, sqlCurrentSummary.netBalance - unlaunchedFixed);
    const dailySafeSpend = remainingBudget / daysRemaining;

    const essentialKeywords = [
      'moradia',
      'casa',
      'aluguel',
      'mercado',
      'supermercado',
      'saúde',
      'saude',
      'transporte',
      'energia',
      'luz',
      'água',
      'agua',
      'internet',
      'educação',
      'educacao',
      'farmácia',
      'farmacia',
    ];

    let essentialsSpent = 0;
    let wantsSpent = 0;

    for (const tx of transactionsDomain.periodTransactions) {
      if (!isExpenseClassification(tx.classification)) continue;
      const catLower = tx.categoryName.toLowerCase();
      const subLower = (tx.subcategory || '').toLowerCase();
      const isEssential =
        tx.classification === 'despesa_fixa' ||
        essentialKeywords.some((k) => catLower.includes(k) || subLower.includes(k));

      if (isEssential) {
        essentialsSpent += tx.amount;
      } else {
        wantsSpent += tx.amount;
      }
    }

    const totalIncome = sqlSelectedSummary.totalIncome;
    const savingsAmount = Math.max(0, sqlSelectedSummary.netBalance);
    const totalSpent = essentialsSpent + wantsSpent;
    const essentialsPct =
      totalSpent > 0 ? (essentialsSpent / totalSpent) * 100 : 0;
    const wantsPct = totalSpent > 0 ? (wantsSpent / totalSpent) * 100 : 0;
    const savingsPct =
      totalIncome > 0 ? (savingsAmount / totalIncome) * 100 : 0;

    return {
      dailySafeSpend,
      remainingBudget,
      daysRemaining,
      essentialsSpent,
      wantsSpent,
      savingsAmount,
      totalIncome,
      essentialsPct,
      wantsPct,
      savingsPct,
    };
  }, [
    transactionsDomain.transactions,
    transactionsDomain.periodTransactions,
    categoriesDomain.fixedExpenses,
    sqlCurrentSummary.netBalance,
    sqlSelectedSummary,
  ]);

  // Fora do memo: com o app aberto de um dia para o outro, o "hoje" do calendário
  // ficaria preso no dia em que o memo foi calculado
  const calendarTodayStr = getTodayDateString();

  // Caixinhas que provisionam uma fixa anual recebem a parcela do mês como
  // aporte programado: aviso, Guardar preenchido e card funcionam sem mudança
  const savingsGoals = useMemo(
    () =>
      resolveProvisionedGoals(
        accountsDomain.savingsGoals,
        categoriesDomain.fixedExpenses,
        transactionsDomain.transactions,
        calendarTodayStr
      ),
    [accountsDomain.savingsGoals, categoriesDomain.fixedExpenses, transactionsDomain.transactions, calendarTodayStr]
  );

  const cashFlowDays = useMemo<CashFlowCalendarDay[]>(() => {
    const parts = selectedMonth.split('-');
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    if (isNaN(year) || isNaN(month)) return [];

    const todayStr = calendarTodayStr;
    const totalDays = new Date(year, month, 0).getDate();
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
    const monthTxs = transactionsDomain.transactions.filter((tx) => tx.date && tx.date.startsWith(monthPrefix));

    const days: CashFlowCalendarDay[] = [];
    const runningBalance = sqlSelectedSummary.netBalance;
    // Vencimentos do mês pela frequência real (semanal aparece toda semana; trimestral só no mês dela)
    const launchedFixed = getLaunchedFixedDates(monthTxs);
    const fixedDueDates = new Map(
      categoriesDomain.fixedExpenses.map((fe) => [
        fe.id,
        getFixedExpenseDueDates(fe, `${monthPrefix}-01`, `${monthPrefix}-${String(totalDays).padStart(2, '0')}`),
      ])
    );

    for (let day = 1; day <= totalDays; day++) {
      const dayStr = `${monthPrefix}-${String(day).padStart(2, '0')}`;
      const items: ScheduledItem[] = [];

      for (const fe of categoriesDomain.fixedExpenses) {
        if (fe.active && fixedDueDates.get(fe.id)?.includes(dayStr)) {
          // Já lançada (talvez em outro dia): o lançamento real aparece no dia dele
          if (isDueDateLaunched(fe, dayStr, launchedFixed.get(fe.id) ?? [])) continue;
          items.push({
            id: `fe-${fe.id}-${day}`,
            title: fe.title,
            amount: fe.amount,
            type: 'fixed_expense',
            isPaidOrLaunched: false,
            fixedExpenseId: fe.id,
            dueDate: dayStr,
            color: fe.categoryColor,
            icon: fe.categoryIcon,
          });
        }
      }

      cardsDomain.creditCards.forEach((card, cardIndex) => {
        if (!card.isActive || Math.min(card.dueDay, totalDays) !== day) return;
        // Fatura que vence neste dia: no dia do vencimento ela é a "fechada"
        const state = getCardInvoiceState(
          card,
          transactionsDomain.transactions,
          cardsDomain.invoicePayments,
          cardIndex === 0,
          new Date(year, month - 1, day)
        );
        const due = [state.closed, state.open].find((inv) => inv && inv.cycle.dueDate === dayStr);
        // Nada a pagar (fatura vazia ou quitada): não polui o calendário com R$ 0,00
        if (!due || due.remaining <= 0) return;
        items.push({
          id: `cc-due-${card.id}-${day}`,
          title: `Fatura ${card.name}`,
          amount: due.remaining,
          type: 'credit_card_invoice',
          isPaidOrLaunched: false,
          dueDate: dayStr,
          color: card.color,
          icon: 'card-outline',
        });
      });

      // Transferências e ajustes de saldo não são entradas nem saídas do mês
      const dayTransactions = monthTxs.filter(
        (tx) =>
          tx.date.startsWith(dayStr) &&
          (tx.classification === 'receita' || isExpenseClassification(tx.classification))
      );
      for (const tx of dayTransactions) {
        items.push({
          id: tx.id,
          title: tx.title,
          amount: tx.amount,
          type: tx.classification === 'receita' ? 'income' : 'fixed_expense',
          isPaidOrLaunched: true,
          transactionId: tx.id,
          dueDate: dayStr,
          color: tx.categoryColor,
          icon: tx.categoryIcon,
        });
      }

      const totalScheduledExpense = items.filter((it) => it.type !== 'income').reduce((sum, it) => sum + it.amount, 0);
      const totalScheduledIncome = items.filter((it) => it.type === 'income').reduce((sum, it) => sum + it.amount, 0);

      days.push({
        date: dayStr,
        dayNumber: day,
        isCurrentMonth: true,
        isToday: dayStr === todayStr,
        items,
        totalScheduledExpense,
        totalScheduledIncome,
        projectedEndDayBalance: runningBalance,
      });
    }

    return days;
  }, [selectedMonth, calendarTodayStr, sqlSelectedSummary.netBalance, transactionsDomain.transactions, categoriesDomain.fixedExpenses, cardsDomain.creditCards, cardsDomain.invoicePayments]);

  // Backup & Reset Topológico
  const exportBackupJSON = useCallback(async (): Promise<string> => {
    if (!db) return '[]';
    return exportDatabaseToBackupJSON(db);
  }, [db]);

  const importBackupJSON = useCallback(
    async (jsonString: string): Promise<{ success: boolean; error?: string }> => {
      if (!db) return { success: false, error: 'Banco de dados não disponível' };
      try {
        const data = JSON.parse(jsonString) as BackupPayloadData;
        if (!data || !Array.isArray(data.categories) || !Array.isArray(data.transactions)) {
          return { success: false, error: 'Formato de arquivo JSON de backup inválido.' };
        }
        await db.withTransactionAsync(async () => {
          await replaceDatabaseDataFromBackup(db, data);
        });
        await reloadAllData();
        return { success: true };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Erro ao restaurar backup.';
        return { success: false, error: msg };
      }
    },
    [db, reloadAllData]
  );

  const resetToDefaults = useCallback(async () => {
    if (!db) return;
    // Uma transação só, terminando no seedEssentials (ver src/db/reset.ts)
    await resetDatabaseToDefaults(db);
    await reloadAllData();
  }, [db, reloadAllData]);

  // Só grava: quem agenda os avisos é o useReminderSync (montado no _layout)
  const updateNotificationPrefs = updateDomainNotificationPrefs;

  // value estável: sem isso, qualquer render do provider re-renderiza todos os consumidores
  const contextValue = useMemo<FinancialContextData>(
    () => ({
      isLoading: isLoading || !analyticsReady,
      dashboardPeriod,
      setDashboardPeriodPreset,
      selectedMonth,
      setSelectedMonth,
      availableMonths: transactionsDomain.availableMonths,

      categories: categoriesDomain.categories,
      paymentMethods: categoriesDomain.paymentMethods,
      fixedExpenses: categoriesDomain.fixedExpenses,
      isPrivacyMode: categoriesDomain.isPrivacyMode,
      togglePrivacyMode: categoriesDomain.togglePrivacyMode,

      userProfile: categoriesDomain.userProfile,
      updateUserProfile: categoriesDomain.updateUserProfile,
      notificationPrefs: categoriesDomain.notificationPrefs,
      updateNotificationPrefs,

      addCategory: categoriesDomain.addCategory,
      updateCategory: categoriesDomain.updateCategory,
      deleteCategory: categoriesDomain.deleteCategory,
      allCategories: categoriesDomain.allCategories,
      setCategoryActive: categoriesDomain.setCategoryActive,
      countCategoryTransactions: categoriesDomain.countCategoryTransactions,
      mergeCategories: categoriesDomain.mergeCategories,
      moveCategory: categoriesDomain.moveCategory,
      reorderCategories: categoriesDomain.reorderCategories,
      reorderSubcategories: categoriesDomain.reorderSubcategories,
      setFavoriteSubcategory: categoriesDomain.setFavoriteSubcategory,

      addPaymentMethod: categoriesDomain.addPaymentMethod,
      updatePaymentMethod: categoriesDomain.updatePaymentMethod,
      deletePaymentMethod: categoriesDomain.deletePaymentMethod,
      reorderPaymentMethods: categoriesDomain.reorderPaymentMethods,
      setFavoritePaymentMethod: categoriesDomain.setFavoritePaymentMethod,

      addFixedExpense: categoriesDomain.addFixedExpense,
      updateFixedExpense: categoriesDomain.updateFixedExpense,
      deleteFixedExpense: categoriesDomain.deleteFixedExpense,
      toggleFixedExpenseActive: categoriesDomain.toggleFixedExpenseActive,

      accounts: accountsDomain.accounts,
      activeAccounts: accountsDomain.activeAccounts,
      addAccount: accountsDomain.addAccount,
      updateAccount: accountsDomain.updateAccount,
      countAccountLinks: accountsDomain.countAccountLinks,
      deleteAccount: accountsDomain.deleteAccount,
      adjustAccountBalance: accountsDomain.adjustAccountBalance,
      transferBetweenAccounts: accountsDomain.transferBetweenAccounts,

      savingsGoals,
      addSavingsGoal: accountsDomain.addSavingsGoal,
      updateSavingsGoal: accountsDomain.updateSavingsGoal,
      deleteSavingsGoal: accountsDomain.deleteSavingsGoal,
      depositSavingsGoal: accountsDomain.depositSavingsGoal,

      creditCards: cardsDomain.creditCards,
      invoicePayments: cardsDomain.invoicePayments,
      addCreditCard: cardsDomain.addCreditCard,
      updateCreditCard: cardsDomain.updateCreditCard,
      deleteCreditCard: cardsDomain.deleteCreditCard,
      getCardInvoices: cardsDomain.getCardInvoices,
      getCurrentCardInvoice: cardsDomain.getCurrentCardInvoice,
      payCardInvoice: cardsDomain.payCardInvoice,

      transactions: transactionsDomain.transactions,
      transactionsVersion: transactionsDomain.transactionsVersion,
      addTransaction: transactionsDomain.addTransaction,
      addInstallmentTransactions: transactionsDomain.addInstallmentTransactions,
      updateTransaction: transactionsDomain.updateTransaction,
      deleteTransaction: transactionsDomain.deleteTransaction,
      deleteInstallmentGroup: transactionsDomain.deleteInstallmentGroup,
      fetchPaginatedTransactions: transactionsDomain.fetchPaginatedTransactions,
      suggestCategoryForTitle: transactionsDomain.suggestCategoryForTitle,
      importBankTransactions: transactionsDomain.importBankTransactions,
      tags: transactionsDomain.tags,
      tagExpenses: transactionsDomain.tagExpenses,
      addTag: transactionsDomain.addTag,
      deleteTag: transactionsDomain.deleteTag,
      getTransactionTags: transactionsDomain.getTransactionTags,
      categoryRules: transactionsDomain.categoryRules,
      achievements: transactionsDomain.achievements,
      activeStreakDays: transactionsDomain.activeStreakDays,
      refreshAchievements: transactionsDomain.refreshAchievements,

      sharedSummary: sharedDomain.sharedSummary,
      dashboardCostMode: sharedDomain.dashboardCostMode,
      setDashboardCostMode: sharedDomain.setDashboardCostMode,
      isSharedAccountActive: sharedDomain.isSharedAccountActive,
      refreshSharedAccountStatus: sharedDomain.refreshSharedAccountStatus,
      getSplitDefaults: sharedDomain.getSplitDefaults,
      loadSharedSummary: sharedDomain.loadSharedSummary,
      splitRules: sharedDomain.splitRules,
      saveSplitRule: sharedDomain.saveSplitRule,
      deleteSplitRule: sharedDomain.deleteSplitRule,
      closures: sharedDomain.closures,
      closureDivergences: sharedDomain.closureDivergences,
      reloadClosures: sharedDomain.reloadClosures,
      getOpenSharedTransactions: sharedDomain.getOpenSharedTransactions,
      confirmCoupleClosure: sharedDomain.confirmCoupleClosure,
      revertClosure: sharedDomain.revertClosure,
      registerMyClosureSide: sharedDomain.registerMyClosureSide,
      unregisterMyClosureSide: sharedDomain.unregisterMyClosureSide,
      confirmMonthClose: sharedDomain.confirmMonthClose,
      updateCoupleSettlement: sharedDomain.updateCoupleSettlement,
      settleCoupleMonth: sharedDomain.settleCoupleMonth,
      reopenCoupleMonth: sharedDomain.reopenCoupleMonth,

      selectedMonthSummary: activeSelectedSummary,
      currentMonthSummary: sqlCurrentSummary,
      selectedMonthTransactions: transactionsDomain.periodTransactions,
      selectedMonthCategoryExpenses: activeSelectedCategoryExpenses,
      categoryBudgets,
      monthlyHistory,
      paymentMethodExpenses,
      dailySpendingTrend,
      financialInsights,
      dailySafeBudget,
      cashFlowDays,

      exportBackupJSON,
      importBackupJSON,
      resetToDefaults,
      reloadAllData,
    }),
    [
      isLoading,
      analyticsReady,
      dashboardPeriod,
      setDashboardPeriodPreset,
      selectedMonth,
      setSelectedMonth,
      transactionsDomain.availableMonths,
      categoriesDomain.categories,
      categoriesDomain.paymentMethods,
      categoriesDomain.fixedExpenses,
      categoriesDomain.isPrivacyMode,
      categoriesDomain.togglePrivacyMode,
      categoriesDomain.userProfile,
      categoriesDomain.updateUserProfile,
      categoriesDomain.notificationPrefs,
      updateNotificationPrefs,
      categoriesDomain.addCategory,
      categoriesDomain.updateCategory,
      categoriesDomain.deleteCategory,
      categoriesDomain.allCategories,
      categoriesDomain.setCategoryActive,
      categoriesDomain.countCategoryTransactions,
      categoriesDomain.mergeCategories,
      categoriesDomain.moveCategory,
      categoriesDomain.reorderCategories,
      categoriesDomain.reorderSubcategories,
      categoriesDomain.setFavoriteSubcategory,
      categoriesDomain.addPaymentMethod,
      categoriesDomain.updatePaymentMethod,
      categoriesDomain.deletePaymentMethod,
      categoriesDomain.reorderPaymentMethods,
      categoriesDomain.setFavoritePaymentMethod,
      categoriesDomain.addFixedExpense,
      categoriesDomain.updateFixedExpense,
      categoriesDomain.deleteFixedExpense,
      categoriesDomain.toggleFixedExpenseActive,
      accountsDomain.accounts,
      accountsDomain.activeAccounts,
      accountsDomain.addAccount,
      accountsDomain.updateAccount,
      accountsDomain.countAccountLinks,
      accountsDomain.deleteAccount,
      accountsDomain.adjustAccountBalance,
      accountsDomain.transferBetweenAccounts,
      savingsGoals,
      accountsDomain.addSavingsGoal,
      accountsDomain.updateSavingsGoal,
      accountsDomain.deleteSavingsGoal,
      accountsDomain.depositSavingsGoal,
      cardsDomain.creditCards,
      cardsDomain.invoicePayments,
      cardsDomain.addCreditCard,
      cardsDomain.updateCreditCard,
      cardsDomain.deleteCreditCard,
      cardsDomain.getCardInvoices,
      cardsDomain.getCurrentCardInvoice,
      cardsDomain.payCardInvoice,
      transactionsDomain.transactions,
      transactionsDomain.transactionsVersion,
      transactionsDomain.addTransaction,
      transactionsDomain.addInstallmentTransactions,
      transactionsDomain.updateTransaction,
      transactionsDomain.deleteTransaction,
      transactionsDomain.deleteInstallmentGroup,
      transactionsDomain.fetchPaginatedTransactions,
      transactionsDomain.suggestCategoryForTitle,
      transactionsDomain.importBankTransactions,
      transactionsDomain.tags,
      transactionsDomain.tagExpenses,
      transactionsDomain.addTag,
      transactionsDomain.deleteTag,
      transactionsDomain.getTransactionTags,
      transactionsDomain.categoryRules,
      transactionsDomain.achievements,
      transactionsDomain.activeStreakDays,
      transactionsDomain.refreshAchievements,
      sharedDomain.sharedSummary,
      sharedDomain.dashboardCostMode,
      sharedDomain.setDashboardCostMode,
      sharedDomain.isSharedAccountActive,
      sharedDomain.refreshSharedAccountStatus,
      sharedDomain.getSplitDefaults,
      sharedDomain.loadSharedSummary,
      sharedDomain.splitRules,
      sharedDomain.saveSplitRule,
      sharedDomain.deleteSplitRule,
      sharedDomain.closures,
      sharedDomain.closureDivergences,
      sharedDomain.reloadClosures,
      sharedDomain.getOpenSharedTransactions,
      sharedDomain.confirmCoupleClosure,
      sharedDomain.revertClosure,
      sharedDomain.registerMyClosureSide,
      sharedDomain.unregisterMyClosureSide,
      sharedDomain.confirmMonthClose,
      sharedDomain.updateCoupleSettlement,
      sharedDomain.settleCoupleMonth,
      sharedDomain.reopenCoupleMonth,
      activeSelectedSummary,
      sqlCurrentSummary,
      transactionsDomain.periodTransactions,
      activeSelectedCategoryExpenses,
      categoryBudgets,
      monthlyHistory,
      paymentMethodExpenses,
      dailySpendingTrend,
      financialInsights,
      dailySafeBudget,
      cashFlowDays,
      exportBackupJSON,
      importBackupJSON,
      resetToDefaults,
      reloadAllData,
    ]
  );

  return (
    <FinancialContext.Provider value={contextValue}>
      {children}
    </FinancialContext.Provider>
  );
};

export const useFinancial = () => {
  const context = useContext(FinancialContext);
  if (!context) {
    throw new Error('useFinancial deve ser utilizado dentro de um FinancialProvider');
  }
  return context;
};

export const useCategories = useFinancial;
