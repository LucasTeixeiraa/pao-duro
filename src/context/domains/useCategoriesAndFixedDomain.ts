import { useCallback, useMemo, useState } from 'react';
import { SQLiteDatabase } from 'expo-sqlite';
import { AppSettingsRepository } from '../../db/repositories/AppSettingsRepository';
import { CategoryRepository, SubcategoryRename } from '../../db/repositories/CategoryRepository';
import { FixedExpenseRepository } from '../../db/repositories/FixedExpenseRepository';
import { PaymentMethodRepository } from '../../db/repositories/PaymentMethodRepository';
import { getTodayDateString } from '../../utils/formatters';
import { getNextDueDate as getNextFixedDueDate } from '../../utils/recurrence';
import {
  cancelScheduledByType,
  scheduleDailyReminder,
  scheduleDueDateReminder,
  scheduleFixedExpenseReminder,
} from '../../services/notifications';
import {
  Category,
  CreditCard,
  FixedExpense,
  NotificationPreferences,
  PaymentMethod,
  UserProfile,
} from '../../types';

/** Nome exibido no perfil até a pessoa editar em Ajustes. */
const DEFAULT_PROFILE_NAME = 'Você';

export function useCategoriesAndFixedDomain(
  db: SQLiteDatabase | null,
  onAfterMutation?: () => void | Promise<void>
) {
  // Todas as categorias do usuário (ativas e inativas); `categories` expõe só as ativas
  const [allCategories, setCategories] = useState<Category[]>([]);
  const categories = useMemo(
    () => allCategories.filter((c) => c.isActive !== false),
    [allCategories]
  );
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [fixedExpenses, setFixedExpenses] = useState<FixedExpense[]>([]);
  const [isPrivacyMode, setIsPrivacyMode] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile>({
    name: DEFAULT_PROFILE_NAME,
    email: 'Planejamento Financeiro Local',
  });
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>({
    dueDateRemindersEnabled: true,
    fixedExpenseRemindersEnabled: true,
    dailyReminderEnabled: true,
    reminderDaysBefore: 2,
  });

  const reloadCategoriesAndFixed = useCallback(async () => {
    if (!db) return;
    const [cats, pms, fes, priv, profName, profEmail, notifDue, notifFixed, notifDaily, notifDays] =
      await Promise.all([
        CategoryRepository.getAll(db),
        PaymentMethodRepository.getAll(db),
        FixedExpenseRepository.getAll(db),
        AppSettingsRepository.getBool(db, 'privacy_mode', false),
        AppSettingsRepository.get(db, 'profile_name'),
        AppSettingsRepository.get(db, 'profile_email'),
        AppSettingsRepository.getBool(db, 'notif_due_date', true),
        AppSettingsRepository.getBool(db, 'notif_fixed_expense', true),
        AppSettingsRepository.getBool(db, 'notif_daily', true),
        AppSettingsRepository.get(db, 'notif_days_before'),
      ]);

    setCategories(cats);
    setPaymentMethods(pms);
    setFixedExpenses(fes);
    setIsPrivacyMode(priv);
    setUserProfile({
      name: profName || DEFAULT_PROFILE_NAME,
      email: profEmail || 'Planejamento Financeiro Local',
    });
    setNotificationPrefs({
      dueDateRemindersEnabled: notifDue,
      fixedExpenseRemindersEnabled: notifFixed,
      dailyReminderEnabled: notifDaily,
      reminderDaysBefore: Math.max(1, Math.min(7, parseInt(notifDays || '2', 10) || 2)),
    });
  }, [db]);

  const togglePrivacyMode = useCallback(async () => {
    if (!db) return;
    const nextVal = !isPrivacyMode;
    setIsPrivacyMode(nextVal);
    await AppSettingsRepository.setBool(db, 'privacy_mode', nextVal);
  }, [db, isPrivacyMode]);

  // Métodos de Categorias
  const reloadCategories = useCallback(async () => {
    if (!db) return;
    setCategories(await CategoryRepository.getAll(db));
  }, [db]);

  const addCategory = useCallback(
    async (catData: Omit<Category, 'id' | 'order'>): Promise<Category> => {
      if (!db) throw new Error('Database não inicializado');
      const newCat = await CategoryRepository.insert(db, catData);
      setCategories((prev) => [...prev, newCat]);
      if (onAfterMutation) void onAfterMutation();
      return newCat;
    },
    [db, onAfterMutation]
  );

  /** Salva a categoria; `renames` leva o histórico das subcategorias renomeadas junto. */
  const updateCategory = useCallback(
    async (category: Category, renames?: SubcategoryRename[]) => {
      if (!db) throw new Error('Database não inicializado');
      await CategoryRepository.update(db, category, renames);
      await reloadCategories();
      if (onAfterMutation) void onAfterMutation();
    },
    [db, reloadCategories, onAfterMutation]
  );

  /** Inativa (false) ou reativa (true). Categorias nunca são excluídas: o histórico fica. */
  const setCategoryActive = useCallback(
    async (id: string, active: boolean) => {
      if (!db) throw new Error('Database não inicializado');
      await CategoryRepository.setActive(db, id, active);
      await reloadCategories();
      if (onAfterMutation) void onAfterMutation();
    },
    [db, reloadCategories, onAfterMutation]
  );

  /** Mantido por compatibilidade: "excluir" categoria = inativar. */
  const deleteCategory = useCallback(
    (id: string) => setCategoryActive(id, false),
    [setCategoryActive]
  );

  /** Mescla a categoria de origem na de destino (histórico migra; a origem fica inativa). */
  const mergeCategories = useCallback(
    async (sourceId: string, targetId: string): Promise<number> => {
      if (!db) throw new Error('Database não inicializado');
      const moved = await CategoryRepository.merge(db, sourceId, targetId);
      await reloadCategories();
      if (onAfterMutation) void onAfterMutation();
      return moved;
    },
    [db, reloadCategories, onAfterMutation]
  );

  const countCategoryTransactions = useCallback(
    async (id: string): Promise<number> => {
      if (!db) return 0;
      return CategoryRepository.countTransactions(db, id);
    },
    [db]
  );

  /** Troca a posição de duas categorias (vizinhas na lista que o usuário está vendo). */
  const moveCategory = useCallback(
    async (categoryId: string, targetCategoryId: string) => {
      if (!db) return;
      await CategoryRepository.swapOrder(db, categoryId, targetCategoryId);
      await reloadCategories();
    },
    [db, reloadCategories]
  );

  const reorderCategories = useCallback(
    async (fromIndex: number, toIndex: number) => {
      if (!db) return;
      await CategoryRepository.reorder(db, fromIndex, toIndex);
      await reloadCategories();
    },
    [db, reloadCategories]
  );

  const reorderSubcategories = useCallback(
    async (categoryId: string, fromIndex: number, toIndex: number) => {
      if (!db) return;
      await CategoryRepository.reorderSubcategories(
        db,
        categoryId,
        fromIndex,
        toIndex
      );
      const reloaded = await CategoryRepository.getAll(db);
      setCategories(reloaded);
      if (onAfterMutation) void onAfterMutation();
    },
    [db, onAfterMutation]
  );

  const setFavoriteSubcategory = useCallback(
    async (categoryId: string, subcategory: string) => {
      if (!db) return;
      const targetCat = categories.find((c) => c.id === categoryId);
      const nextFav =
        targetCat?.favoriteSubcategory === subcategory ? undefined : subcategory;
      await CategoryRepository.setFavoriteSubcategory(db, categoryId, nextFav);
      const reloaded = await CategoryRepository.getAll(db);
      setCategories(reloaded);
      if (onAfterMutation) void onAfterMutation();
    },
    [db, categories, onAfterMutation]
  );

  // Formas de Pagamento
  const addPaymentMethod = useCallback(
    async (methodData: Omit<PaymentMethod, 'id' | 'order'>): Promise<PaymentMethod> => {
      if (!db) throw new Error('Database não inicializado');
      const newMethod = await PaymentMethodRepository.insert(db, methodData);
      setPaymentMethods((prev) => [...prev, newMethod]);
      if (onAfterMutation) void onAfterMutation();
      return newMethod;
    },
    [db, onAfterMutation]
  );

  const updatePaymentMethod = useCallback(
    async (method: PaymentMethod) => {
      if (!db) throw new Error('Database não inicializado');
      await PaymentMethodRepository.update(db, method);
      setPaymentMethods((prev) =>
        prev.map((m) => (m.id === method.id ? method : m))
      );
      if (onAfterMutation) void onAfterMutation();
    },
    [db, onAfterMutation]
  );

  const deletePaymentMethod = useCallback(
    async (id: string) => {
      if (!db) throw new Error('Database não inicializado');
      await PaymentMethodRepository.delete(db, id);
      setPaymentMethods((prev) => prev.filter((m) => m.id !== id));
      if (onAfterMutation) void onAfterMutation();
    },
    [db, onAfterMutation]
  );

  const setFavoritePaymentMethod = useCallback(
    async (id: string) => {
      if (!db) return;
      await PaymentMethodRepository.setFavorite(db, id);
      const reloaded = await PaymentMethodRepository.getAll(db);
      setPaymentMethods(reloaded);
      if (onAfterMutation) void onAfterMutation();
    },
    [db, onAfterMutation]
  );

  const reorderPaymentMethods = useCallback(
    async (fromIndex: number, toIndex: number) => {
      if (!db) return;
      await PaymentMethodRepository.reorder(db, fromIndex, toIndex);
      const reloaded = await PaymentMethodRepository.getAll(db);
      setPaymentMethods(reloaded);
      if (onAfterMutation) void onAfterMutation();
    },
    [db, onAfterMutation]
  );

  // Despesas Fixas
  const addFixedExpense = useCallback(
    async (expenseData: Omit<FixedExpense, 'id' | 'createdAt'>): Promise<FixedExpense> => {
      if (!db) throw new Error('Database não inicializado');
      const newExpense = await FixedExpenseRepository.insert(db, expenseData);
      setFixedExpenses((prev) => [...prev, newExpense]);
      if (onAfterMutation) void onAfterMutation();
      return newExpense;
    },
    [db, onAfterMutation]
  );

  const updateFixedExpense = useCallback(
    async (expense: FixedExpense) => {
      if (!db) throw new Error('Database não inicializado');
      await FixedExpenseRepository.update(db, expense);
      setFixedExpenses((prev) =>
        prev.map((fe) => (fe.id === expense.id ? expense : fe))
      );
      if (onAfterMutation) void onAfterMutation();
    },
    [db, onAfterMutation]
  );

  const deleteFixedExpense = useCallback(
    async (id: string) => {
      if (!db) throw new Error('Database não inicializado');
      await FixedExpenseRepository.delete(db, id);
      setFixedExpenses((prev) => prev.filter((fe) => fe.id !== id));
      if (onAfterMutation) void onAfterMutation();
    },
    [db, onAfterMutation]
  );

  const toggleFixedExpenseActive = useCallback(
    async (id: string) => {
      if (!db) throw new Error('Database não inicializado');
      await FixedExpenseRepository.toggleActive(db, id);
      setFixedExpenses((prev) =>
        prev.map((fe) => (fe.id === id ? { ...fe, active: !fe.active } : fe))
      );
      if (onAfterMutation) void onAfterMutation();
    },
    [db, onAfterMutation]
  );

  // Perfil e Notificações
  const updateUserProfile = useCallback(
    async (profile: UserProfile) => {
      if (!db) return;
      await Promise.all([
        AppSettingsRepository.set(db, 'profile_name', profile.name),
        AppSettingsRepository.set(db, 'profile_email', profile.email),
      ]);
      setUserProfile(profile);
    },
    [db]
  );

  const updateNotificationPrefs = useCallback(
    async (prefs: NotificationPreferences, activeCards: CreditCard[] = []) => {
      if (!db) return;
      await Promise.all([
        AppSettingsRepository.setBool(
          db,
          'notif_due_date',
          prefs.dueDateRemindersEnabled
        ),
        AppSettingsRepository.setBool(
          db,
          'notif_fixed_expense',
          prefs.fixedExpenseRemindersEnabled
        ),
        AppSettingsRepository.setBool(
          db,
          'notif_daily',
          prefs.dailyReminderEnabled
        ),
        AppSettingsRepository.set(
          db,
          'notif_days_before',
          String(prefs.reminderDaysBefore)
        ),
      ]);
      setNotificationPrefs(prefs);

      await cancelScheduledByType([
        'due_date_reminder',
        'fixed_expense_reminder',
        'daily_reminder',
      ]);

      const now = new Date();
      const getNextDueDate = (dayOfMonth: number): Date => {
        const clamped = Math.max(1, Math.min(28, dayOfMonth));
        const candidate = new Date(now.getFullYear(), now.getMonth(), clamped);
        if (candidate <= now) {
          candidate.setMonth(candidate.getMonth() + 1);
        }
        return candidate;
      };

      if (prefs.dailyReminderEnabled) {
        await scheduleDailyReminder();
      }
      if (prefs.dueDateRemindersEnabled) {
        for (const card of activeCards) {
          if (card.isActive) {
            await scheduleDueDateReminder(
              card.name,
              getNextDueDate(card.dueDay),
              0,
              prefs.reminderDaysBefore
            );
          }
        }
      }
      if (prefs.fixedExpenseRemindersEnabled) {
        // Próximo vencimento pela frequência real (semanal, trimestral, anual…)
        const today = getTodayDateString();
        for (const fe of fixedExpenses) {
          if (!fe.active) continue;
          const next = getNextFixedDueDate(fe, today);
          if (!next) continue;
          const [y, m, d] = next.split('-').map(Number);
          await scheduleFixedExpenseReminder(
            fe.title,
            new Date(y, m - 1, d),
            fe.amount,
            prefs.reminderDaysBefore
          );
        }
      }
    },
    [db, fixedExpenses]
  );

  return {
    categories,
    allCategories,
    setCategories,
    paymentMethods,
    setPaymentMethods,
    fixedExpenses,
    setFixedExpenses,
    isPrivacyMode,
    setIsPrivacyMode,
    togglePrivacyMode,
    userProfile,
    setUserProfile,
    updateUserProfile,
    notificationPrefs,
    setNotificationPrefs,
    updateNotificationPrefs,
    reloadCategoriesAndFixed,
    addCategory,
    updateCategory,
    deleteCategory,
    setCategoryActive,
    mergeCategories,
    countCategoryTransactions,
    moveCategory,
    reorderCategories,
    reorderSubcategories,
    setFavoriteSubcategory,
    addPaymentMethod,
    updatePaymentMethod,
    deletePaymentMethod,
    setFavoritePaymentMethod,
    reorderPaymentMethods,
    addFixedExpense,
    updateFixedExpense,
    deleteFixedExpense,
    toggleFixedExpenseActive,
  };
}
