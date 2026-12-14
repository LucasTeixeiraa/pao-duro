import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../context/FinancialContext';
import { Transaction } from '../types';
import { getTodayDateTimeString } from '../utils/formatters';

/**
 * Ações comuns a toda lista de lançamentos (Início e Extrato):
 * editar, excluir com confirmação e repetir hoje.
 * Renderize <TransactionActionModals actions={...} /> na mesma tela.
 */
export function useTransactionActions() {
  const { addTransaction, deleteTransaction, deleteInstallmentGroup, getTransactionTags } =
    useFinancial();
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [toDelete, setToDelete] = useState<Transaction | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Abrir um Modal enquanto o teclado da busca fecha travava a apresentação no
  // Android: fecha o teclado primeiro e só então abre (o último toque vale).
  const pendingOpen = useRef<(() => void) | null>(null);
  const afterKeyboard = useCallback((open: () => void) => {
    pendingOpen.current?.();
    if (!Keyboard.isVisible()) {
      pendingOpen.current = null;
      open();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      sub.remove();
      clearTimeout(timer);
      pendingOpen.current = null;
      open();
    };
    const sub = Keyboard.addListener('keyboardDidHide', finish);
    const timer = setTimeout(finish, 400);
    // Cancelar = descartar sem abrir (um toque mais novo substitui este)
    pendingOpen.current = () => {
      done = true;
      sub.remove();
      clearTimeout(timer);
    };
    Keyboard.dismiss();
  }, []);
  useEffect(() => () => pendingOpen.current?.(), []);

  const openEditor = useCallback((tx: Transaction) => afterKeyboard(() => setEditing(tx)), [afterKeyboard]);
  const requestDelete = useCallback((tx: Transaction) => afterKeyboard(() => setToDelete(tx)), [afterKeyboard]);

  const duplicateToday = useCallback(
    async (tx: Transaction) => {
      try {
        // A lista não carrega as tags de cada lançamento: busca antes de copiar
        const tags = await getTransactionTags(tx.id).catch(() => tx.tags ?? []);
        await addTransaction({
          title: tx.title,
          description: tx.description,
          amount: tx.amount,
          date: getTodayDateTimeString(),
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
          // Transferências precisam das duas pontas para serem repetidas
          destinationAccountId: tx.destinationAccountId,
          savingsGoalId: tx.savingsGoalId,
          transferType: tx.transferType,
          isShared: tx.isShared,
          paidBy: tx.paidBy,
          customMyWeightPct: tx.customMyWeightPct,
          customPartnerWeightPct: tx.customPartnerWeightPct,
          tags: tags.length > 0 ? tags : undefined,
        });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (err) {
        Alert.alert(
          'Não foi possível repetir',
          err instanceof Error ? err.message : 'Tente novamente.'
        );
      }
    },
    [addTransaction, getTransactionTags]
  );

  const confirmDelete = useCallback(async () => {
    if (!toDelete) return;
    setIsDeleting(true);
    try {
      await deleteTransaction(toDelete.id);
      setToDelete(null);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      Alert.alert(
        'Não foi possível excluir',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    } finally {
      setIsDeleting(false);
    }
  }, [toDelete, deleteTransaction]);

  /** Compra parcelada: exclui todas as parcelas da série. */
  const confirmDeleteSeries = useCallback(async () => {
    if (!toDelete?.installmentGroupId) return;
    setIsDeleting(true);
    try {
      await deleteInstallmentGroup(toDelete.installmentGroupId);
      setToDelete(null);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      Alert.alert(
        'Não foi possível excluir',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    } finally {
      setIsDeleting(false);
    }
  }, [toDelete, deleteInstallmentGroup]);

  /** Props prontas para espalhar em <TransactionItem /> */
  const itemHandlers = useMemo(
    () => ({
      onPress: openEditor,
      onEdit: openEditor,
      onDelete: requestDelete,
      onDuplicateToday: duplicateToday,
    }),
    [duplicateToday, openEditor, requestDelete]
  );

  return {
    editing,
    setEditing,
    toDelete,
    setToDelete,
    isDeleting,
    confirmDelete,
    confirmDeleteSeries,
    duplicateToday,
    itemHandlers,
  };
}

export type TransactionActions = ReturnType<typeof useTransactionActions>;
