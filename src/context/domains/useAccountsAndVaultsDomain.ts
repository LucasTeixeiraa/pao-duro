import { useCallback, useMemo, useState } from 'react';
import { SQLiteDatabase } from 'expo-sqlite';
import { AccountRepository } from '../../db/repositories/AccountRepository';
import { SavingsGoalRepository } from '../../db/repositories/SavingsGoalRepository';
import { TransactionRepository } from '../../db/repositories/TransactionRepository';
import { Account, SavingsGoal, Transaction, TransferType } from '../../types';
import { getTodayDateString } from '../../utils/formatters';

export function useAccountsAndVaultsDomain(
  db: SQLiteDatabase | null,
  onAfterMutation?: () => void | Promise<void>
) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.isActive).sort((a, b) => a.order - b.order),
    [accounts]
  );

  const reloadAccountsAndGoals = useCallback(async () => {
    if (!db) return;
    const [accs, goals] = await Promise.all([
      AccountRepository.getAll(db),
      SavingsGoalRepository.getAll(db),
    ]);
    setAccounts(accs);
    setSavingsGoals(goals);
  }, [db]);

  const addAccount = useCallback(
    async (
      accData: Omit<Account, 'id' | 'createdAt'> & { id?: string }
    ): Promise<Account> => {
      if (!db) throw new Error('Database não inicializado');
      const newAcc = await AccountRepository.insert(db, accData);
      setAccounts((prev) => [...prev, newAcc].sort((a, b) => a.order - b.order));
      if (onAfterMutation) void onAfterMutation();
      return newAcc;
    },
    [db, onAfterMutation]
  );

  const updateAccount = useCallback(
    async (account: Account) => {
      if (!db) throw new Error('Database não inicializado');
      await AccountRepository.update(db, account);
      // Recarrega do banco: o saldo não vem da tela (pode estar desatualizado)
      await reloadAccountsAndGoals();
      if (onAfterMutation) void onAfterMutation();
    },
    [db, reloadAccountsAndGoals, onAfterMutation]
  );

  /** O que perde o vínculo se a conta for excluída (para a confirmação). */
  const countAccountLinks = useCallback(
    async (id: string) => {
      if (!db) return { transactions: 0, categories: 0, paymentMethods: 0, cards: 0, vaults: 0 };
      return AccountRepository.countLinks(db, id);
    },
    [db]
  );

  const deleteAccount = useCallback(
    async (id: string) => {
      if (!db) throw new Error('Database não inicializado');
      await AccountRepository.delete(db, id);
      await reloadAccountsAndGoals();
      if (onAfterMutation) void onAfterMutation();
    },
    [db, reloadAccountsAndGoals, onAfterMutation]
  );

  const adjustAccountBalance = useCallback(
    async (
      accountId: string,
      newBalance: number,
      notes?: string,
      createTransaction: boolean = true
    ) => {
      if (!db) throw new Error('Database não inicializado');
      await AccountRepository.adjustBalance(
        db,
        accountId,
        newBalance,
        notes,
        createTransaction
      );
      await reloadAccountsAndGoals();
      if (onAfterMutation) void onAfterMutation();
    },
    [db, reloadAccountsAndGoals, onAfterMutation]
  );

  const transferBetweenAccounts = useCallback(
    async (params: {
      fromAccountId: string;
      toAccountId?: string;
      toSavingsGoalId?: string;
      amount: number;
      transferType: TransferType;
      date?: string;
      note?: string;
    }): Promise<Transaction> => {
      if (!db) throw new Error('Database não inicializado');
      const transferType = params.transferType;
      const title =
        transferType === 'bank_to_bank'
          ? 'Transferência entre Contas'
          : transferType === 'bank_to_vault'
          ? 'Aplicação em Caixinha'
          : transferType === 'vault_to_bank'
          ? 'Resgate de Caixinha'
          : transferType === 'bank_to_cash'
          ? 'Saque em Dinheiro'
          : 'Depósito em Conta';

      const tx = await TransactionRepository.insert(db, {
        title,
        description: params.note,
        amount: params.amount,
        date: params.date || getTodayDateString(),
        classification: 'transferencia_interna',
        categoryId: 'cat-transferencia',
        categoryName: 'Transferência Interna',
        categoryIcon: 'swap-horiz',
        categoryColor: '#06B6D4', // mesma cor da categoria técnica (schema.ts)
        accountId: params.fromAccountId,
        destinationAccountId: params.toAccountId,
        savingsGoalId: params.toSavingsGoalId,
        transferType: params.transferType,
      });

      await reloadAccountsAndGoals();
      if (onAfterMutation) void onAfterMutation();
      return tx;
    },
    [db, reloadAccountsAndGoals, onAfterMutation]
  );

  const addSavingsGoal = useCallback(
    async (goalData: Omit<SavingsGoal, 'id' | 'createdAt'>): Promise<SavingsGoal> => {
      if (!db) throw new Error('Database não inicializado');
      const newGoal = await SavingsGoalRepository.insert(db, goalData);
      setSavingsGoals((prev) => [...prev, newGoal]);
      if (onAfterMutation) void onAfterMutation();
      return newGoal;
    },
    [db, onAfterMutation]
  );

  const updateSavingsGoal = useCallback(
    async (goal: SavingsGoal) => {
      if (!db) throw new Error('Database não inicializado');
      await SavingsGoalRepository.update(db, goal);
      setSavingsGoals((prev) =>
        prev.map((g) => (g.id === goal.id ? goal : g))
      );
      if (onAfterMutation) void onAfterMutation();
    },
    [db, onAfterMutation]
  );

  const deleteSavingsGoal = useCallback(
    async (id: string) => {
      if (!db) throw new Error('Database não inicializado');
      await SavingsGoalRepository.delete(db, id);
      await reloadAccountsAndGoals();
      if (onAfterMutation) void onAfterMutation();
    },
    [db, reloadAccountsAndGoals, onAfterMutation]
  );

  // Aporte manual, sem conta envolvida. Para movimentar dinheiro entre conta e
  // caixinha use transferBetweenAccounts (caminho único, com saldo automático).
  const depositSavingsGoal = useCallback(
    async (id: string, amount: number) => {
      if (!db) throw new Error('Database não inicializado');
      await SavingsGoalRepository.deposit(db, id, amount);
      const reloaded = await SavingsGoalRepository.getAll(db);
      setSavingsGoals(reloaded);
      if (onAfterMutation) void onAfterMutation();
    },
    [db, onAfterMutation]
  );

  return {
    accounts,
    setAccounts,
    activeAccounts,
    savingsGoals,
    setSavingsGoals,
    reloadAccountsAndGoals,
    addAccount,
    updateAccount,
    countAccountLinks,
    deleteAccount,
    adjustAccountBalance,
    transferBetweenAccounts,
    addSavingsGoal,
    updateSavingsGoal,
    deleteSavingsGoal,
    depositSavingsGoal,
  };
}
