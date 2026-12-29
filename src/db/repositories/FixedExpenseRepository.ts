import { SQLiteDatabase } from 'expo-sqlite';
import { DurationMode, FixedExpense, RecurrenceType } from '../../types';

interface FixedExpenseRow {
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
}

/** Vencimentos ignorados de cada fixa, em ordem. */
export async function readFixedExpenseSkips(db: SQLiteDatabase): Promise<Map<string, string[]>> {
  const rows = await db.getAllAsync<{ fixed_expense_id: string; due_date: string }>(
    'SELECT fixed_expense_id, due_date FROM fixed_expense_skips ORDER BY due_date ASC'
  );
  const map = new Map<string, string[]>();
  for (const { fixed_expense_id: id, due_date: date } of rows) map.set(id, [...(map.get(id) ?? []), date]);
  return map;
}

/** Grava vencimentos ignorados. Para usar dentro de uma transação já aberta. */
export async function insertFixedExpenseSkips(db: SQLiteDatabase, id: string, dueDates: string[]): Promise<void> {
  for (const dueDate of dueDates) {
    await db.runAsync(
      'INSERT OR IGNORE INTO fixed_expense_skips (fixed_expense_id, due_date, created_at) VALUES (?, ?, ?)',
      [id, dueDate, Date.now()]
    );
  }
}

async function updateRow(db: SQLiteDatabase, fe: FixedExpense): Promise<void> {
  await db.runAsync(
    `UPDATE fixed_expenses
     SET title = ?, amount = ?, category_id = ?, category_name = ?, category_icon = ?, category_color = ?,
         subcategory = ?, payment_method_id = ?, payment_method_name = ?, recurrence = ?,
         custom_interval_months = ?, due_day = ?, duration_mode = ?, duration_months = ?,
         end_date = ?, start_date = ?, active = ?
     WHERE id = ?`,
    [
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
      fe.id,
    ]
  );
}

export const FixedExpenseRepository = {
  async getAll(db: SQLiteDatabase): Promise<FixedExpense[]> {
    const rows = await db.getAllAsync<FixedExpenseRow>(
      'SELECT * FROM fixed_expenses ORDER BY due_day ASC, title ASC'
    );
    const skips = await readFixedExpenseSkips(db);

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      amount: r.amount,
      categoryId: r.category_id,
      categoryName: r.category_name,
      categoryIcon: r.category_icon,
      categoryColor: r.category_color,
      subcategory: r.subcategory ?? undefined,
      paymentMethodId: r.payment_method_id ?? undefined,
      paymentMethodName: r.payment_method_name ?? undefined,
      recurrence: r.recurrence as RecurrenceType,
      customIntervalMonths: r.custom_interval_months ?? undefined,
      dueDay: r.due_day,
      durationMode: r.duration_mode as DurationMode,
      durationMonths: r.duration_months ?? undefined,
      endDate: r.end_date ?? undefined,
      startDate: r.start_date,
      active: r.active === 1,
      createdAt: r.created_at,
      skippedDates: skips.get(r.id),
    }));
  },

  async insert(
    db: SQLiteDatabase,
    fe: Omit<FixedExpense, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
  ): Promise<FixedExpense> {
    const id =
      fe.id || `fe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = fe.createdAt ?? Date.now();

    const newFE: FixedExpense = {
      id,
      title: fe.title,
      amount: fe.amount,
      categoryId: fe.categoryId,
      categoryName: fe.categoryName,
      categoryIcon: fe.categoryIcon,
      categoryColor: fe.categoryColor,
      subcategory: fe.subcategory,
      paymentMethodId: fe.paymentMethodId,
      paymentMethodName: fe.paymentMethodName,
      recurrence: fe.recurrence,
      customIntervalMonths: fe.customIntervalMonths,
      dueDay: fe.dueDay,
      durationMode: fe.durationMode,
      durationMonths: fe.durationMonths,
      endDate: fe.endDate,
      startDate: fe.startDate,
      active: fe.active ?? true,
      createdAt,
    };

    await db.runAsync(
      `INSERT INTO fixed_expenses (
        id, title, amount, category_id, category_name, category_icon, category_color,
        subcategory, payment_method_id, payment_method_name, recurrence, custom_interval_months,
        due_day, duration_mode, duration_months, end_date, start_date, active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newFE.id,
        newFE.title,
        newFE.amount,
        newFE.categoryId,
        newFE.categoryName,
        newFE.categoryIcon,
        newFE.categoryColor,
        newFE.subcategory ?? null,
        newFE.paymentMethodId ?? null,
        newFE.paymentMethodName ?? null,
        newFE.recurrence,
        newFE.customIntervalMonths ?? null,
        newFE.dueDay,
        newFE.durationMode,
        newFE.durationMonths ?? null,
        newFE.endDate ?? null,
        newFE.startDate,
        newFE.active ? 1 : 0,
        newFE.createdAt,
      ]
    );

    return newFE;
  },

  async update(db: SQLiteDatabase, fe: FixedExpense): Promise<void> {
    await db.withTransactionAsync(async () => {
      // Mudou de quanto em quanto tempo repete: uma semana ignorada viraria o mês inteiro
      await db.runAsync(
        `DELETE FROM fixed_expense_skips WHERE fixed_expense_id = ? AND EXISTS (
           SELECT 1 FROM fixed_expenses WHERE id = ? AND (recurrence <> ? OR custom_interval_months IS NOT ?)
         )`,
        [fe.id, fe.id, fe.recurrence, fe.customIntervalMonths ?? null]
      );
      await updateRow(db, fe);
    });
  },

  /** Ignora vencimentos (férias, mês sem cobrança). Repetir não duplica. */
  async skip(db: SQLiteDatabase, id: string, dueDates: string[]): Promise<void> {
    await db.withTransactionAsync(() => insertFixedExpenseSkips(db, id, dueDates));
  },

  /** Desfaz: os vencimentos voltam a ser cobrados. */
  async unskip(db: SQLiteDatabase, id: string, dueDates: string[]): Promise<void> {
    await db.withTransactionAsync(async () => {
      for (const dueDate of dueDates) {
        await db.runAsync('DELETE FROM fixed_expense_skips WHERE fixed_expense_id = ? AND due_date = ?', [id, dueDate]);
      }
    });
  },

  async delete(db: SQLiteDatabase, id: string): Promise<void> {
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM fixed_expense_skips WHERE fixed_expense_id = ?', [id]);
      await db.runAsync('DELETE FROM fixed_expenses WHERE id = ?', [id]);
    });
  },

  async toggleActive(db: SQLiteDatabase, id: string): Promise<void> {
    await db.runAsync(
      'UPDATE fixed_expenses SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END WHERE id = ?',
      [id]
    );
  },

  async bulkInsert(
    db: SQLiteDatabase,
    expenses: FixedExpense[]
  ): Promise<void> {
    await db.withTransactionAsync(async () => {
      for (const fe of expenses) {
        await db.runAsync(
          `INSERT OR REPLACE INTO fixed_expenses (
            id, title, amount, category_id, category_name, category_icon, category_color,
            subcategory, payment_method_id, payment_method_name, recurrence, custom_interval_months,
            due_day, duration_mode, duration_months, end_date, start_date, active, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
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
            fe.createdAt,
          ]
        );
      }
    });
  },
};
