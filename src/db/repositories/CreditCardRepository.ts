import { SQLiteDatabase } from 'expo-sqlite';
import { CreditCard, CreditCardInvoice, InvoicePayment } from '../../types';
import {
  deleteInvoicePaymentTransactionsOfCard,
  insertInvoicePaymentTransaction,
} from '../invoicePaymentLedger';

interface CreditCardRow {
  id: string;
  name: string;
  last_digits: string | null;
  credit_limit: number;
  closing_day: number;
  due_day: number;
  color: string;
  icon: string;
  account_id?: string | null;
  is_active: number;
  created_at: number;
  institution?: string | null;
}

interface InvoiceRow {
  id: string;
  credit_card_id: string;
  period_start: string;
  period_end: string;
  due_date: string;
  total_amount: number;
  paid_amount: number;
  status: 'open' | 'closed' | 'paid' | 'partial';
  created_at: number;
}

interface InvoicePaymentRow {
  id: string;
  credit_card_id: string;
  invoice_id: string;
  amount: number;
  date: string;
  note: string | null;
  created_at: number;
}

const formatDateOnly = (d: string): string => {
  if (!d) return '';
  return d.split('T')[0];
};

export const CreditCardRepository = {
  async getAll(db: SQLiteDatabase): Promise<CreditCard[]> {
    const rows = await db.getAllAsync<CreditCardRow>(
      'SELECT * FROM credit_cards ORDER BY is_active DESC, name ASC'
    );

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      lastDigits: r.last_digits ?? undefined,
      limit: r.credit_limit,
      closingDay: r.closing_day,
      dueDay: r.due_day,
      color: r.color,
      icon: r.icon,
      accountId: r.account_id ?? undefined,
      isActive: r.is_active === 1,
      createdAt: r.created_at,
      institution: (r.institution as CreditCard['institution']) ?? undefined,
    }));
  },

  async insert(
    db: SQLiteDatabase,
    card: Omit<CreditCard, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
  ): Promise<CreditCard> {
    const id =
      card.id || `card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = card.createdAt ?? Date.now();

    const newCard: CreditCard = {
      id,
      name: card.name,
      lastDigits: card.lastDigits,
      limit: card.limit,
      closingDay: card.closingDay,
      dueDay: card.dueDay,
      color: card.color,
      icon: card.icon || 'card-outline',
      accountId: card.accountId,
      isActive: card.isActive ?? true,
      createdAt,
    };

    await db.runAsync(
      `INSERT INTO credit_cards (
        id, name, last_digits, credit_limit, closing_day, due_day, color, icon,
        is_active, created_at, account_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newCard.id,
        newCard.name,
        newCard.lastDigits ?? null,
        newCard.limit,
        newCard.closingDay,
        newCard.dueDay,
        newCard.color,
        newCard.icon,
        newCard.isActive ? 1 : 0,
        newCard.createdAt,
        newCard.accountId ?? null,
      ]
    );

    return newCard;
  },

  async update(db: SQLiteDatabase, card: CreditCard): Promise<void> {
    await db.runAsync(
      `UPDATE credit_cards
       SET name = ?, last_digits = ?, credit_limit = ?, closing_day = ?, due_day = ?,
           color = ?, icon = ?, is_active = ?, account_id = ?
       WHERE id = ?`,
      [
        card.name,
        card.lastDigits ?? null,
        card.limit,
        card.closingDay,
        card.dueDay,
        card.color,
        card.icon,
        card.isActive ? 1 : 0,
        card.accountId ?? null,
        card.id,
      ]
    );
  },

  async delete(db: SQLiteDatabase, id: string): Promise<void> {
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        'UPDATE transactions SET credit_card_id = NULL WHERE credit_card_id = ?',
        [id]
      );
      // Os lançamentos dos pagamentos saem junto (o saldo das contas não muda)
      await deleteInvoicePaymentTransactionsOfCard(db, id);
      await db.runAsync('DELETE FROM invoice_payments WHERE credit_card_id = ?', [
        id,
      ]);
      await db.runAsync('DELETE FROM credit_card_invoices WHERE credit_card_id = ?', [
        id,
      ]);
      await db.runAsync('DELETE FROM credit_cards WHERE id = ?', [id]);
    });
  },

  async getCurrentInvoice(
    db: SQLiteDatabase,
    cardId: string
  ): Promise<CreditCardInvoice | null> {
    // Tenta obter a fatura aberta mais recente
    let row = await db.getFirstAsync<InvoiceRow>(
      `SELECT * FROM credit_card_invoices
       WHERE credit_card_id = ? AND status = 'open'
       ORDER BY period_end DESC LIMIT 1`,
      [cardId]
    );

    // Se não houver fatura aberta, busca a mais recente de qualquer status
    if (!row) {
      row = await db.getFirstAsync<InvoiceRow>(
        `SELECT * FROM credit_card_invoices
         WHERE credit_card_id = ?
         ORDER BY period_end DESC LIMIT 1`,
        [cardId]
      );
    }

    if (!row) return null;

    return {
      id: row.id,
      creditCardId: row.credit_card_id,
      periodStart: row.period_start,
      periodEnd: row.period_end,
      dueDate: row.due_date,
      totalAmount: row.total_amount,
      paidAmount: row.paid_amount,
      status: row.status,
      createdAt: row.created_at,
    };
  },

  async getInvoices(
    db: SQLiteDatabase,
    cardId: string
  ): Promise<CreditCardInvoice[]> {
    const rows = await db.getAllAsync<InvoiceRow>(
      `SELECT * FROM credit_card_invoices
       WHERE credit_card_id = ?
       ORDER BY period_end DESC`,
      [cardId]
    );

    return rows.map((r) => ({
      id: r.id,
      creditCardId: r.credit_card_id,
      periodStart: r.period_start,
      periodEnd: r.period_end,
      dueDate: r.due_date,
      totalAmount: r.total_amount,
      paidAmount: r.paid_amount,
      status: r.status,
      createdAt: r.created_at,
    }));
  },

  async upsertInvoice(
    db: SQLiteDatabase,
    invoice: Omit<CreditCardInvoice, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
    }
  ): Promise<CreditCardInvoice> {
    const id =
      invoice.id || `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = invoice.createdAt ?? Date.now();

    const normalizedInvoice: CreditCardInvoice = {
      id,
      creditCardId: invoice.creditCardId,
      periodStart: formatDateOnly(invoice.periodStart),
      periodEnd: formatDateOnly(invoice.periodEnd),
      dueDate: formatDateOnly(invoice.dueDate),
      totalAmount: invoice.totalAmount,
      paidAmount: invoice.paidAmount,
      status: invoice.status,
      createdAt,
    };

    await db.runAsync(
      `INSERT INTO credit_card_invoices (
        id, credit_card_id, period_start, period_end, due_date, total_amount, paid_amount, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        credit_card_id = excluded.credit_card_id,
        period_start = excluded.period_start,
        period_end = excluded.period_end,
        due_date = excluded.due_date,
        total_amount = excluded.total_amount,
        paid_amount = excluded.paid_amount,
        status = excluded.status`,
      [
        normalizedInvoice.id,
        normalizedInvoice.creditCardId,
        normalizedInvoice.periodStart,
        normalizedInvoice.periodEnd,
        normalizedInvoice.dueDate,
        normalizedInvoice.totalAmount,
        normalizedInvoice.paidAmount,
        normalizedInvoice.status,
        normalizedInvoice.createdAt,
      ]
    );

    return normalizedInvoice;
  },

  async addInvoicePayment(
    db: SQLiteDatabase,
    payment: Omit<InvoicePayment, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
      accountId?: string;
      invoiceMeta?: {
        periodStart: string;
        periodEnd: string;
        dueDate: string;
        totalAmount: number;
      };
    }
  ): Promise<InvoicePayment> {
    const id =
      payment.id || `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = payment.createdAt ?? Date.now();

    const newPayment: InvoicePayment = {
      id,
      creditCardId: payment.creditCardId,
      invoiceId: payment.invoiceId,
      amount: payment.amount,
      date: formatDateOnly(payment.date),
      note: payment.note,
      createdAt,
    };

    await db.withTransactionAsync(async () => {
      // 0. Garante existência do registro da fatura na tabela pai (PRAGMA foreign_keys = ON)
      let invoice = await db.getFirstAsync<InvoiceRow>(
        'SELECT total_amount, status FROM credit_card_invoices WHERE id = ?',
        [newPayment.invoiceId]
      );

      if (!invoice) {
        const meta = payment.invoiceMeta;
        const pEnd = meta?.periodEnd ? formatDateOnly(meta.periodEnd) : newPayment.date;
        const pStart = meta?.periodStart ? formatDateOnly(meta.periodStart) : newPayment.date;
        const dDate = meta?.dueDate ? formatDateOnly(meta.dueDate) : pEnd;
        const tAmount = meta?.totalAmount ?? newPayment.amount;

        await db.runAsync(
          `INSERT INTO credit_card_invoices (
            id, credit_card_id, period_start, period_end, due_date, total_amount, paid_amount, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 0, 'open', ?)`,
          [
            newPayment.invoiceId,
            newPayment.creditCardId,
            pStart,
            pEnd,
            dDate,
            tAmount,
            createdAt,
          ]
        );
        invoice = {
          id: newPayment.invoiceId,
          credit_card_id: newPayment.creditCardId,
          period_start: pStart,
          period_end: pEnd,
          due_date: dDate,
          total_amount: tAmount,
          paid_amount: 0,
          status: 'open',
          created_at: createdAt,
        };
      }

      // 1. Insere o pagamento
      await db.runAsync(
        `INSERT INTO invoice_payments (id, credit_card_id, invoice_id, amount, date, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          newPayment.id,
          newPayment.creditCardId,
          newPayment.invoiceId,
          newPayment.amount,
          newPayment.date,
          newPayment.note ?? null,
          newPayment.createdAt,
        ]
      );

      // 2. Calcula total já pago para a fatura
      const sumResult = await db.getFirstAsync<{ total_paid: number | null }>(
        'SELECT SUM(amount) as total_paid FROM invoice_payments WHERE invoice_id = ?',
        [newPayment.invoiceId]
      );
      const totalPaid = sumResult?.total_paid ?? 0;

      // 3. Atualiza valor pago e status da fatura
      const effectiveTotal = payment.invoiceMeta?.totalAmount ?? invoice.total_amount;
      let newStatus: 'open' | 'closed' | 'paid' | 'partial' = invoice.status;
      if (effectiveTotal > 0 && totalPaid >= effectiveTotal) {
        newStatus = 'paid';
      } else if (totalPaid > 0) {
        newStatus = 'partial';
      }

      await db.runAsync(
        'UPDATE credit_card_invoices SET total_amount = ?, paid_amount = ?, status = ? WHERE id = ?',
        [effectiveTotal, totalPaid, newStatus, newPayment.invoiceId]
      );

      // 4. Se houver conta bancária vinculada, debita o valor do pagamento do saldo da conta
      const effectiveAccountId =
        payment.accountId ??
        (
          await db.getFirstAsync<{ account_id: string | null }>(
            'SELECT account_id FROM credit_cards WHERE id = ?',
            [newPayment.creditCardId]
          )
        )?.account_id;

      if (effectiveAccountId) {
        await db.runAsync(
          'UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?',
          [newPayment.amount, effectiveAccountId]
        );
      }

      // 5. Lançamento no Extrato (guarda a conta debitada, para desfazer depois)
      await insertInvoicePaymentTransaction(db, {
        id: newPayment.id,
        creditCardId: newPayment.creditCardId,
        amount: newPayment.amount,
        date: newPayment.date,
        createdAt: newPayment.createdAt,
        accountId: effectiveAccountId,
      });
    });

    return newPayment;
  },

  async getAllInvoicePayments(db: SQLiteDatabase): Promise<InvoicePayment[]> {
    const rows = await db.getAllAsync<InvoicePaymentRow>(
      'SELECT * FROM invoice_payments ORDER BY date DESC, created_at DESC'
    );

    return rows.map((r) => ({
      id: r.id,
      creditCardId: r.credit_card_id,
      invoiceId: r.invoice_id,
      amount: r.amount,
      date: r.date,
      note: r.note ?? undefined,
      createdAt: r.created_at,
    }));
  },

  async getInvoicePayments(
    db: SQLiteDatabase,
    invoiceId: string
  ): Promise<InvoicePayment[]> {
    const rows = await db.getAllAsync<InvoicePaymentRow>(
      `SELECT * FROM invoice_payments
       WHERE invoice_id = ?
       ORDER BY date DESC, created_at DESC`,
      [invoiceId]
    );

    return rows.map((r) => ({
      id: r.id,
      creditCardId: r.credit_card_id,
      invoiceId: r.invoice_id,
      amount: r.amount,
      date: r.date,
      note: r.note ?? undefined,
      createdAt: r.created_at,
    }));
  },
};
