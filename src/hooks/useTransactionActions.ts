import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../context/FinancialContext';
import { eventForDate } from '../domain/events/events';
import { Transaction } from '../types';
import { canRepeatToday } from '../utils/classification';
import { getTodayDateString, getTodayDateTimeString } from '../utils/formatters';
import { runWithPressLock } from '../utils/pressLock';

/** Tempo em que o aviso "Repetido hoje · Desfazer" fica na tela. */
const UNDO_WINDOW_MS = 5000;

/**
 * Ações comuns a toda lista de lançamentos (Início e Extrato):
 * editar, excluir com confirmação e repetir hoje.
 * Renderize <TransactionActionModals actions={...} /> na mesma tela.
 */
export function useTransactionActions() {
  const { addTransaction, deleteTransaction, deleteInstallmentGroup, getTransactionTags, events } =
    useFinancial();
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [toDelete, setToDelete] = useState<Transaction | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  // Último "Repetir hoje": a cópia criada fica disponível para Desfazer por alguns segundos
  const [repeated, setRepeated] = useState<Transaction | null>(null);
  const repeatLock = useRef(false);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    []
  );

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

  const repeatNow = useCallback(
    async (tx: Transaction) => {
      if (!canRepeatToday(tx)) return;
      try {
        // A lista não carrega as tags de cada lançamento: busca antes de copiar
        const tags = await getTransactionTags(tx.id).catch(() => tx.tags ?? []);
        const created = await addTransaction({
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
          isShared: tx.isShared,
          paidBy: tx.paidBy,
          customMyWeightPct: tx.customMyWeightPct,
          customPartnerWeightPct: tx.customPartnerWeightPct,
          houseFunding: tx.houseFunding,
          // A cópia é de hoje: vale a viagem ou o evento de hoje, não o do original
          eventId:
            tx.classification === 'despesa_variavel' ? eventForDate(events, getTodayDateString())?.id : undefined,
          tags: tags.length > 0 ? tags : undefined,
        });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        if (undoTimer.current) clearTimeout(undoTimer.current);
        setRepeated(created);
        undoTimer.current = setTimeout(() => setRepeated(null), UNDO_WINDOW_MS);
      } catch (err) {
        Alert.alert(
          'Não foi possível repetir',
          err instanceof Error ? err.message : 'Tente novamente.'
        );
      }
    },
    [addTransaction, getTransactionTags, events]
  );

  /** Trava síncrona: um deslize que dispara duas vezes não cria duas cópias. */
  const duplicateToday = useCallback(
    (tx: Transaction) => {
      void runWithPressLock(repeatLock, () => repeatNow(tx));
    },
    [repeatNow]
  );

  /** Desfaz o último "Repetir hoje" (exclui a cópia; o saldo volta junto). */
  const undoRepeat = useCallback(async () => {
    if (!repeated) return;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setRepeated(null);
    try {
      await deleteTransaction(repeated.id);
    } catch (err) {
      Alert.alert(
        'Não foi possível desfazer',
        err instanceof Error ? err.message : 'Exclua a cópia pelo Extrato.'
      );
    }
  }, [repeated, deleteTransaction]);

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
    repeated,
    undoRepeat,
    itemHandlers,
  };
}

export type TransactionActions = ReturnType<typeof useTransactionActions>;
