import { SQLiteDatabase } from 'expo-sqlite';
import { SavingsGoal } from '../../types';

interface SavingsGoalRow {
  id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  color: string;
  icon: string;
  account_id?: string | null;
  yield_label?: string | null;
  auto_amount?: number | null;
  auto_day?: number | null;
  auto_account_id?: string | null;
  provision_fixed_id?: string | null;
  is_completed: number;
  created_at: number;
}

const formatDateOnly = (d?: string): string | null => {
  if (!d) return null;
  return d.split('T')[0];
};

/** Na provisão a parcela é calculada na leitura (annualProvision); nunca vai para o banco. */
const storedAutoAmount = (goal: Pick<SavingsGoal, 'autoAmount' | 'provisionFixedId'>): number | null =>
  goal.provisionFixedId ? null : (goal.autoAmount ?? null);

/** Caixinha sem meta (alvo 0) nunca fica "concluída". */
function isGoalReached(current: number, target: number): boolean {
  return target > 0 && current >= target;
}

export const SavingsGoalRepository = {
  async getAll(db: SQLiteDatabase): Promise<SavingsGoal[]> {
    const rows = await db.getAllAsync<SavingsGoalRow>(
      'SELECT * FROM savings_goals ORDER BY is_completed ASC, created_at DESC'
    );

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      targetAmount: r.target_amount,
      currentAmount: r.current_amount,
      targetDate: r.target_date ?? undefined,
      color: r.color,
      icon: r.icon,
      accountId: r.account_id ?? undefined,
      yieldLabel: r.yield_label ?? undefined,
      autoAmount: r.auto_amount ?? undefined,
      autoDay: r.auto_day ?? undefined,
      autoAccountId: r.auto_account_id ?? undefined,
      provisionFixedId: r.provision_fixed_id ?? undefined,
      isCompleted: r.is_completed === 1,
      createdAt: r.created_at,
    }));
  },

  async getById(db: SQLiteDatabase, id: string): Promise<SavingsGoal | null> {
    const r = await db.getFirstAsync<SavingsGoalRow>(
      'SELECT * FROM savings_goals WHERE id = ?',
      [id]
    );

    if (!r) return null;

    return {
      id: r.id,
      name: r.name,
      targetAmount: r.target_amount,
      currentAmount: r.current_amount,
      targetDate: r.target_date ?? undefined,
      color: r.color,
      icon: r.icon,
      accountId: r.account_id ?? undefined,
      yieldLabel: r.yield_label ?? undefined,
      autoAmount: r.auto_amount ?? undefined,
      autoDay: r.auto_day ?? undefined,
      autoAccountId: r.auto_account_id ?? undefined,
      provisionFixedId: r.provision_fixed_id ?? undefined,
      isCompleted: r.is_completed === 1,
      createdAt: r.created_at,
    };
  },

  async insert(
    db: SQLiteDatabase,
    goal: Omit<SavingsGoal, 'id' | 'createdAt'> & {
      id?: string;
      createdAt?: number;
    }
  ): Promise<SavingsGoal> {
    const id =
      goal.id || `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = goal.createdAt ?? Date.now();
    const currentAmount = goal.currentAmount ?? 0;
    const isCompleted = goal.isCompleted ?? isGoalReached(currentAmount, goal.targetAmount);

    const newGoal: SavingsGoal = {
      id,
      name: goal.name,
      targetAmount: goal.targetAmount,
      currentAmount,
      targetDate: formatDateOnly(goal.targetDate) ?? undefined,
      color: goal.color,
      icon: goal.icon,
      accountId: goal.accountId,
      yieldLabel: goal.yieldLabel,
      autoAmount: storedAutoAmount(goal) ?? undefined,
      autoDay: goal.autoDay,
      autoAccountId: goal.autoAccountId,
      provisionFixedId: goal.provisionFixedId,
      isCompleted,
      createdAt,
    };

    await db.runAsync(
      `INSERT INTO savings_goals (
        id, name, target_amount, current_amount, target_date, color, icon,
        is_completed, created_at, account_id, yield_label,
        auto_amount, auto_day, auto_account_id, provision_fixed_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newGoal.id,
        newGoal.name,
        newGoal.targetAmount,
        newGoal.currentAmount,
        newGoal.targetDate ?? null,
        newGoal.color,
        newGoal.icon,
        newGoal.isCompleted ? 1 : 0,
        newGoal.createdAt,
        newGoal.accountId ?? null,
        newGoal.yieldLabel ?? null,
        newGoal.autoAmount ?? null,
        newGoal.autoDay ?? null,
        newGoal.autoAccountId ?? null,
        newGoal.provisionFixedId ?? null,
      ]
    );

    return newGoal;
  },

  async update(db: SQLiteDatabase, goal: SavingsGoal): Promise<void> {
    // Recalcula sempre: subir a meta reabre a caixinha
    const isCompleted = isGoalReached(goal.currentAmount, goal.targetAmount);

    await db.runAsync(
      `UPDATE savings_goals
       SET name = ?, target_amount = ?, current_amount = ?, target_date = ?,
           color = ?, icon = ?, is_completed = ?, account_id = ?, yield_label = ?,
           auto_amount = ?, auto_day = ?, auto_account_id = ?, provision_fixed_id = ?
       WHERE id = ?`,
      [
        goal.name,
        goal.targetAmount,
        goal.currentAmount,
        formatDateOnly(goal.targetDate),
        goal.color,
        goal.icon,
        isCompleted ? 1 : 0,
        goal.accountId ?? null,
        goal.yieldLabel ?? null,
        storedAutoAmount(goal),
        goal.autoDay ?? null,
        goal.autoAccountId ?? null,
        goal.provisionFixedId ?? null,
        goal.id,
      ]
    );
  },

  async delete(db: SQLiteDatabase, id: string): Promise<void> {
    await db.withTransactionAsync(async () => {
      const goal = await db.getFirstAsync<SavingsGoalRow>(
        'SELECT id, current_amount, account_id FROM savings_goals WHERE id = ?',
        [id]
      );

      if (goal && goal.current_amount > 0) {
        let targetAccountId = goal.account_id;
        if (!targetAccountId) {
          const favAcc = await db.getFirstAsync<{ id: string }>(
            'SELECT id FROM accounts WHERE is_favorite = 1 AND is_active = 1 LIMIT 1'
          );
          targetAccountId = favAcc?.id || null;
        }
        if (!targetAccountId) {
          const anyAcc = await db.getFirstAsync<{ id: string }>(
            'SELECT id FROM accounts WHERE is_active = 1 ORDER BY display_order ASC LIMIT 1'
          );
          targetAccountId = anyAcc?.id || null;
        }

        if (targetAccountId) {
          // Devolve o saldo guardado da caixinha para o saldo livre da conta vinculada (ou principal)
          await db.runAsync(
            'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?',
            [goal.current_amount, targetAccountId]
          );
        }
      }

      await db.runAsync(
        'UPDATE transactions SET savings_goal_id = NULL WHERE savings_goal_id = ?',
        [id]
      );

      await db.runAsync('DELETE FROM savings_goals WHERE id = ?', [id]);
    });
  },

  async deposit(
    db: SQLiteDatabase,
    id: string,
    amount: number
  ): Promise<void> {
    await db.withTransactionAsync(async () => {
      const row = await db.getFirstAsync<SavingsGoalRow>(
        'SELECT target_amount, current_amount FROM savings_goals WHERE id = ?',
        [id]
      );

      if (!row) return;

      const newCurrent = Math.round((row.current_amount + amount) * 100) / 100;
      const isCompleted = isGoalReached(newCurrent, row.target_amount) ? 1 : 0;

      await db.runAsync(
        'UPDATE savings_goals SET current_amount = ?, is_completed = ? WHERE id = ?',
        [newCurrent, isCompleted, id]
      );
    });
  },
};
