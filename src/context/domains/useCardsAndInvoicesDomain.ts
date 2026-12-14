import { useCallback, useState } from 'react';
import { SQLiteDatabase } from 'expo-sqlite';
import { CreditCardRepository } from '../../db/repositories/CreditCardRepository';
import { CreditCard, CreditCardInvoice, InvoicePayment } from '../../types';

export function useCardsAndInvoicesDomain(
  db: SQLiteDatabase | null,
  onAfterMutation?: () => void | Promise<void>
) {
  const [creditCards, setCreditCards] = useState<CreditCard[]>([]);
  const [invoicePayments, setInvoicePayments] = useState<InvoicePayment[]>([]);

  const reloadCardsAndPayments = useCallback(async () => {
    if (!db) return;
    const [cards, payments] = await Promise.all([
      CreditCardRepository.getAll(db),
      CreditCardRepository.getAllInvoicePayments(db),
    ]);
    setCreditCards(cards);
    setInvoicePayments(payments);
  }, [db]);

  const addCreditCard = useCallback(
    async (cardData: Omit<CreditCard, 'id' | 'createdAt'>): Promise<CreditCard> => {
      if (!db) throw new Error('Database não inicializado');
      const newCard = await CreditCardRepository.insert(db, cardData);
      setCreditCards((prev) => [...prev, newCard]);
      if (onAfterMutation) void onAfterMutation();
      return newCard;
    },
    [db, onAfterMutation]
  );

  const updateCreditCard = useCallback(
    async (card: CreditCard) => {
      if (!db) throw new Error('Database não inicializado');
      await CreditCardRepository.update(db, card);
      setCreditCards((prev) =>
        prev.map((c) => (c.id === card.id ? card : c))
      );
      if (onAfterMutation) void onAfterMutation();
    },
    [db, onAfterMutation]
  );

  const deleteCreditCard = useCallback(
    async (id: string) => {
      if (!db) throw new Error('Database não inicializado');
      await CreditCardRepository.delete(db, id);
      setCreditCards((prev) => prev.filter((c) => c.id !== id));
      if (onAfterMutation) void onAfterMutation();
    },
    [db, onAfterMutation]
  );

  const getCardInvoices = useCallback(
    async (cardId: string): Promise<CreditCardInvoice[]> => {
      if (!db) return [];
      return CreditCardRepository.getInvoices(db, cardId);
    },
    [db]
  );

  const getCurrentCardInvoice = useCallback(
    async (cardId: string): Promise<CreditCardInvoice | null> => {
      if (!db) return null;
      return CreditCardRepository.getCurrentInvoice(db, cardId);
    },
    [db]
  );

  const payCardInvoice = useCallback(
    async (
      paymentData: Omit<InvoicePayment, 'id' | 'createdAt'> & {
        accountId?: string;
        invoiceMeta?: {
          periodStart: string;
          periodEnd: string;
          dueDate: string;
          totalAmount: number;
        };
      }
    ): Promise<InvoicePayment> => {
      if (!db) throw new Error('Database não inicializado');
      const payment = await CreditCardRepository.addInvoicePayment(db, paymentData);
      await reloadCardsAndPayments();
      if (onAfterMutation) void onAfterMutation();
      return payment;
    },
    [db, reloadCardsAndPayments, onAfterMutation]
  );

  return {
    creditCards,
    setCreditCards,
    invoicePayments,
    setInvoicePayments,
    reloadCardsAndPayments,
    addCreditCard,
    updateCreditCard,
    deleteCreditCard,
    getCardInvoices,
    getCurrentCardInvoice,
    payCardInvoice,
  };
}
