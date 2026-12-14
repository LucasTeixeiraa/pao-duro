import { useCallback, useState } from 'react';
import { File } from 'expo-file-system';
import { SQLiteDatabase } from 'expo-sqlite';
import { AchievementRepository } from '../../db/repositories/AchievementRepository';
import { CategoryRulesRepository } from '../../db/repositories/CategoryRulesRepository';
import { TagRepository } from '../../db/repositories/TagRepository';
import { TransactionRepository } from '../../db/repositories/TransactionRepository';
import {
  CategoryRule,
  DashboardPeriodFilter,
  Tag,
  Transaction,
  TransactionClassification,
  UserAchievement,
} from '../../types';
import { ParsedBankTransaction } from '../../utils/bankStatementParser';
import { addMonthsToDateString } from '../../utils/formatters';

const deleteLocalReceipt = (uri?: string) => {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch (e) {
    console.warn('Erro ao deletar comprovante local:', e);
  }
};

function computeActiveStreak(txs: Transaction[]): number {
  if (!txs || txs.length === 0) return 0;
  const uniqueDates = Array.from(
    new Set(txs.map((t) => t.date.slice(0, 10)))
  ).sort().reverse();

  if (uniqueDates.length === 0) return 0;
  // Datas locais: toISOString usaria UTC e viraria o dia às 21h no Brasil
  const localDay = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const now = new Date();
  const today = localDay(now);
  const yesterday = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));

  if (uniqueDates[0] !== today && uniqueDates[0] !== yesterday) {
    return 0;
  }

  let streak = 0;
  const [y, m, d] = uniqueDates[0].split('-').map(Number);
  const expected = new Date(y, m - 1, d);
  for (const dateStr of uniqueDates) {
    if (dateStr !== localDay(expected)) break;
    streak++;
    expected.setDate(expected.getDate() - 1);
  }
  return streak;
}

export function useTransactionsDomain(
  db: SQLiteDatabase | null,
  getDashboardPeriod: () => DashboardPeriodFilter,
  onAfterMutation?: () => void | Promise<void>
) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [transactionsVersion, setTransactionsVersion] = useState(0);
  const [periodTransactions, setPeriodTransactions] = useState<Transaction[]>([]);
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);
  const [categoryRules, setCategoryRules] = useState<CategoryRule[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [tagExpenses, setTagExpenses] = useState<
    { tag: Tag; amount: number; count: number }[]
  >([]);
  const [achievements, setAchievements] = useState<UserAchievement[]>([]);
  const [activeStreakDays, setActiveStreakDays] = useState(0);

  const reloadTransactionsAndRules = useCallback(async () => {
    if (!db) return;
    const period = getDashboardPeriod();
    const [allTxs, months, rules, loadedTags, tagExps, achs] = await Promise.all([
      TransactionRepository.getAll(db),
      TransactionRepository.getAvailableMonths(db),
      CategoryRulesRepository.getAll(db),
      TagRepository.getAll(db),
      TagRepository.getExpensesByTagRange(db, period.startDate, period.endDate),
      AchievementRepository.getAll(db),
    ]);
    setTransactions(allTxs);
    setTransactionsVersion((v) => v + 1);
    setAvailableMonths(months);
    setCategoryRules(rules);
    setTags(loadedTags);
    setTagExpenses(tagExps);
    setAchievements(achs);
    setActiveStreakDays(computeActiveStreak(allTxs));
  }, [db, getDashboardPeriod]);

  const addTransaction = useCallback(
    async (data: Omit<Transaction, 'id' | 'createdAt'>): Promise<Transaction> => {
      if (!db) throw new Error('Database não inicializado');
      const newTransaction = await TransactionRepository.insert(db, data);
      const updated = [newTransaction, ...transactions];
      setTransactions(updated);
      setTransactionsVersion((v) => v + 1);

      const period = getDashboardPeriod();
      const months = await TransactionRepository.getAvailableMonths(db);
      setAvailableMonths(months);

      // Auto-categorização
      void CategoryRulesRepository.learn(
        db,
        newTransaction.title,
        newTransaction.categoryId,
        newTransaction.categoryName,
        newTransaction.subcategory,
        newTransaction.paymentMethodId,
        newTransaction.paymentMethodName
      ).then(async () => {
        const rules = await CategoryRulesRepository.getAll(db);
        setCategoryRules(rules);
      });

      setActiveStreakDays(computeActiveStreak(updated));
      void AchievementRepository.checkAndRefreshAchievements(db).then(async () => {
        const achs = await AchievementRepository.getAll(db);
        setAchievements(achs);
      });

      void TagRepository.getExpensesByTagRange(db, period.startDate, period.endDate).then(
        (te) => setTagExpenses(te)
      );

      if (onAfterMutation) void onAfterMutation();
      return newTransaction;
    },
    [db, transactions, getDashboardPeriod, onAfterMutation]
  );

  const addInstallmentTransactions = useCallback(
    async (
      baseData: Omit<Transaction, 'id' | 'createdAt'>,
      installmentsCount: number
    ): Promise<Transaction[]> => {
      if (!db) throw new Error('Database não inicializado');
      const count = Math.max(2, Math.min(24, Math.round(installmentsCount)));
      const groupId = `inst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const totalCents = Math.round(baseData.amount * 100);
      const baseInstallmentCents = Math.floor(totalCents / count);
      const remainderCents = totalCents - baseInstallmentCents * count;

      const itemsToInsert: Omit<Transaction, 'id' | 'createdAt'>[] = [];
      for (let i = 0; i < count; i++) {
        const thisCents = baseInstallmentCents + (i === 0 ? remainderCents : 0);
        const installmentDate = addMonthsToDateString(baseData.date, i);
        itemsToInsert.push({
          ...baseData,
          title: `${baseData.title} (${i + 1}/${count})`,
          amount: thisCents / 100,
          date: installmentDate,
          installmentGroupId: groupId,
          installmentNumber: i + 1,
          totalInstallments: count,
        });
      }

      const created = await TransactionRepository.insertInstallmentsBatch(
        db,
        itemsToInsert
      );
      const updated = [...created, ...transactions];
      setTransactions(updated);
      setTransactionsVersion((v) => v + 1);

      const months = await TransactionRepository.getAvailableMonths(db);
      setAvailableMonths(months);

      void CategoryRulesRepository.learn(
        db,
        baseData.title,
        baseData.categoryId,
        baseData.categoryName,
        baseData.subcategory,
        baseData.paymentMethodId,
        baseData.paymentMethodName
      ).then(async () => {
        const rules = await CategoryRulesRepository.getAll(db);
        setCategoryRules(rules);
      });

      setActiveStreakDays(computeActiveStreak(updated));
      void AchievementRepository.checkAndRefreshAchievements(db).then(async () => {
        const achs = await AchievementRepository.getAll(db);
        setAchievements(achs);
      });

      if (onAfterMutation) void onAfterMutation();
      return created;
    },
    [db, transactions, onAfterMutation]
  );

  const updateTransaction = useCallback(
    async (transaction: Transaction) => {
      if (!db) throw new Error('Database não inicializado');
      // Usa o que foi de fato gravado (as regras de domínio podem ajustar o rateio)
      const saved = await TransactionRepository.update(db, transaction);
      const updated = transactions.map((t) =>
        t.id === transaction.id ? saved : t
      );
      setTransactions(updated);
      setTransactionsVersion((v) => v + 1);

      const period = getDashboardPeriod();
      const months = await TransactionRepository.getAvailableMonths(db);
      setAvailableMonths(months);

      void CategoryRulesRepository.learn(
        db,
        transaction.title,
        transaction.categoryId,
        transaction.categoryName,
        transaction.subcategory,
        transaction.paymentMethodId,
        transaction.paymentMethodName
      );

      void TagRepository.getExpensesByTagRange(db, period.startDate, period.endDate).then(
        (te) => setTagExpenses(te)
      );

      if (onAfterMutation) void onAfterMutation();
    },
    [db, transactions, getDashboardPeriod, onAfterMutation]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      if (!db) throw new Error('Database não inicializado');
      const target = transactions.find((t) => t.id === id);
      await TransactionRepository.delete(db, id);
      if (target?.receiptUri) {
        const stillReferenced = transactions.some(
          (t) => t.id !== id && t.receiptUri === target.receiptUri
        );
        if (!stillReferenced) {
          deleteLocalReceipt(target.receiptUri);
        }
      }
      const updated = transactions.filter((t) => t.id !== id);
      setTransactions(updated);
      setTransactionsVersion((v) => v + 1);

      const period = getDashboardPeriod();
      const months = await TransactionRepository.getAvailableMonths(db);
      setAvailableMonths(months);

      void TagRepository.getExpensesByTagRange(db, period.startDate, period.endDate).then(
        (te) => setTagExpenses(te)
      );

      if (onAfterMutation) void onAfterMutation();
    },
    [db, transactions, getDashboardPeriod, onAfterMutation]
  );

  const deleteInstallmentGroup = useCallback(
    async (groupId: string) => {
      if (!db) throw new Error('Database não inicializado');
      const targets = transactions.filter((t) => t.installmentGroupId === groupId);
      await TransactionRepository.deleteInstallmentGroup(db, groupId);
      for (const target of targets) {
        if (target.receiptUri) {
          deleteLocalReceipt(target.receiptUri);
        }
      }
      const updated = transactions.filter((t) => t.installmentGroupId !== groupId);
      setTransactions(updated);
      setTransactionsVersion((v) => v + 1);

      const period = getDashboardPeriod();
      const months = await TransactionRepository.getAvailableMonths(db);
      setAvailableMonths(months);

      void TagRepository.getExpensesByTagRange(db, period.startDate, period.endDate).then(
        (te) => setTagExpenses(te)
      );

      if (onAfterMutation) void onAfterMutation();
    },
    [db, transactions, getDashboardPeriod, onAfterMutation]
  );

  const fetchPaginatedTransactions = useCallback(
    async (options: {
      limit?: number;
      offset?: number;
      startDate?: string;
      endDate?: string;
      classification?: Transaction['classification'];
      categoryId?: string;
      accountId?: string;
      onlyShared?: boolean;
      searchQuery?: string;
    }) => {
      if (!db) {
        return { items: [], totalCount: 0, hasMore: false, incomeTotal: 0, expenseTotal: 0 };
      }
      return TransactionRepository.getPaginated(db, options);
    },
    [db]
  );

  const fetchCursorPaginatedTransactions = useCallback(
    async (options: {
      limit?: number;
      cursorDate?: string;
      cursorCreatedAt?: number;
      startDate?: string;
      endDate?: string;
      classification?: TransactionClassification;
      categoryId?: string;
      searchQuery?: string;
    }) => {
      if (!db) {
        return { items: [], nextCursorDate: null, nextCursorCreatedAt: null, hasMore: false };
      }
      return TransactionRepository.getCursorPaginated(db, options);
    },
    [db]
  );

  const suggestCategoryForTitle = useCallback(
    async (title: string): Promise<CategoryRule | null> => {
      if (!db) return null;
      return CategoryRulesRepository.match(db, title);
    },
    [db]
  );

  const addTag = useCallback(
    async (name: string, color?: string, icon?: string): Promise<Tag> => {
      if (!db) throw new Error('Database não inicializado');
      const newTag = await TagRepository.insert(db, name, color, icon);
      const updated = await TagRepository.getAll(db);
      setTags(updated);
      return newTag;
    },
    [db]
  );

  const deleteTag = useCallback(
    async (id: string): Promise<void> => {
      if (!db) return;
      const period = getDashboardPeriod();
      await TagRepository.delete(db, id);
      const [updated, expenses] = await Promise.all([
        TagRepository.getAll(db),
        TagRepository.getExpensesByTagRange(db, period.startDate, period.endDate),
      ]);
      setTags(updated);
      setTagExpenses(expenses);
    },
    [db, getDashboardPeriod]
  );

  const getTransactionTags = useCallback(
    async (txId: string): Promise<string[]> => {
      if (!db) return [];
      return TagRepository.getTagsForTransaction(db, txId);
    },
    [db]
  );

  const refreshAchievements = useCallback(async (): Promise<UserAchievement[]> => {
    if (!db) return [];
    await AchievementRepository.checkAndRefreshAchievements(db);
    const updated = await AchievementRepository.getAll(db);
    setAchievements(updated);
    return updated;
  }, [db]);

  const importBankTransactions = useCallback(
    async (
      items: ParsedBankTransaction[],
      categoryId: string,
      categoryName: string,
      categoryIcon: string,
      categoryColor: string,
      paymentMethodId?: string,
      paymentMethodName?: string,
      creditCardId?: string
    ): Promise<{ importedCount: number; duplicateCount: number }> => {
      if (!db) throw new Error('Database não inicializado');

      const existingHashes = await TransactionRepository.getAllImportHashes(db);
      let importedCount = 0;
      let duplicateCount = 0;

      for (const item of items) {
        // Linhas sem valor (ex.: saldo informativo do banco) não viram lançamento
        if (!(item.amount > 0)) continue;
        if (existingHashes.has(item.importHash)) {
          duplicateCount++;
          continue;
        }

        const matchedRule = await CategoryRulesRepository.match(db, item.title);
        const resolvedCatId =
          matchedRule?.categoryId || item.suggestedCategoryId || categoryId;
        const resolvedCatName =
          matchedRule?.categoryName || item.suggestedCategoryName || categoryName;
        const resolvedSub = matchedRule?.subcategory || undefined;
        const resolvedPmId = matchedRule?.paymentMethodId || paymentMethodId;
        const resolvedPmName =
          matchedRule?.paymentMethodName || paymentMethodName;

        await TransactionRepository.insert(db, {
          title: item.title,
          description: item.rawDescription,
          amount: item.amount,
          date: item.date,
          classification: item.classification,
          categoryId: resolvedCatId,
          categoryName: resolvedCatName,
          categoryIcon,
          categoryColor,
          subcategory: resolvedSub,
          paymentMethodId: resolvedPmId,
          paymentMethodName: resolvedPmName,
          creditCardId,
          importHash: item.importHash,
        }, { resolveAccount: false }); // extrato é histórico: não mexe no saldo atual

        await CategoryRulesRepository.learn(
          db,
          item.title,
          resolvedCatId,
          resolvedCatName,
          resolvedSub,
          resolvedPmId,
          resolvedPmName
        );

        existingHashes.add(item.importHash);
        importedCount++;
      }

      await reloadTransactionsAndRules();
      await refreshAchievements();
      if (onAfterMutation) void onAfterMutation();

      return { importedCount, duplicateCount };
    },
    [db, reloadTransactionsAndRules, refreshAchievements, onAfterMutation]
  );

  return {
    transactions,
    transactionsVersion,
    setTransactions,
    periodTransactions,
    setPeriodTransactions,
    availableMonths,
    setAvailableMonths,
    categoryRules,
    setCategoryRules,
    tags,
    setTags,
    tagExpenses,
    setTagExpenses,
    achievements,
    setAchievements,
    activeStreakDays,
    setActiveStreakDays,
    reloadTransactionsAndRules,
    addTransaction,
    addInstallmentTransactions,
    updateTransaction,
    deleteTransaction,
    deleteInstallmentGroup,
    fetchPaginatedTransactions,
    fetchCursorPaginatedTransactions,
    suggestCategoryForTitle,
    addTag,
    deleteTag,
    getTransactionTags,
    refreshAchievements,
    importBankTransactions,
  };
}
