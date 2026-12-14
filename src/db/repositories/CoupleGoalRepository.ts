import { SQLiteDatabase } from 'expo-sqlite';
import { CoupleGoal } from '../../types';
import { roundTo2Decimals } from '../../utils/currencyMath';

interface CoupleGoalRow {
  id: string;
  name: string;
  target_amount: number;
  target_date: string | null;
  icon: string;
  color: string;
  my_contributed: number;
  partner_contributed: number;
  created_at: number;
  updated_at: number;
  is_deleted: number;
}

/** Item de meta no arquivo cifrado do casal (visto do lado de quem envia). */
export interface CoupleGoalSyncItem {
  id: string;
  name: string;
  targetAmount: number;
  targetDate?: string;
  icon: string;
  color: string;
  /** Aportes de quem enviou (vira `partnerContributed` do outro lado) */
  senderContributed: number;
  createdAt: number;
  updatedAt: number;
  isDeleted: boolean;
}

export const mapCoupleGoalRow = (r: CoupleGoalRow): CoupleGoal => ({
  id: r.id,
  name: r.name,
  targetAmount: r.target_amount,
  targetDate: r.target_date ?? undefined,
  icon: r.icon,
  color: r.color,
  myContributed: r.my_contributed,
  partnerContributed: r.partner_contributed,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  isDeleted: r.is_deleted === 1,
});

const validate = (name: string, targetAmount: number) => {
  if (!name.trim()) throw new Error('Dê um nome para a meta.');
  if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
    throw new Error('O valor alvo precisa ser maior que zero.');
  }
};

export const CoupleGoalRepository = {
  /** Metas visíveis (sem as excluídas), mais recentes primeiro. */
  async getAll(db: SQLiteDatabase): Promise<CoupleGoal[]> {
    const rows = await db.getAllAsync<CoupleGoalRow>(
      'SELECT * FROM couple_goals WHERE is_deleted = 0 ORDER BY created_at DESC'
    );
    return rows.map(mapCoupleGoalRow);
  },

  /** Todas, inclusive as excluídas (o "apagado" também precisa chegar ao outro aparelho). */
  async getAllIncludingDeleted(db: SQLiteDatabase): Promise<CoupleGoal[]> {
    const rows = await db.getAllAsync<CoupleGoalRow>('SELECT * FROM couple_goals ORDER BY created_at ASC');
    return rows.map(mapCoupleGoalRow);
  },

  async insert(
    db: SQLiteDatabase,
    goal: { name: string; targetAmount: number; targetDate?: string; icon?: string; color?: string }
  ): Promise<CoupleGoal> {
    validate(goal.name, goal.targetAmount);
    const now = Date.now();
    const id = `cgoal-${now}-${Math.random().toString(36).slice(2, 8)}`;
    await db.runAsync(
      `INSERT INTO couple_goals (id, name, target_amount, target_date, icon, color,
         my_contributed, partner_contributed, created_at, updated_at, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 0)`,
      [
        id,
        goal.name.trim(),
        roundTo2Decimals(goal.targetAmount),
        goal.targetDate ?? null,
        goal.icon ?? 'heart',
        goal.color ?? '#8B5CF6',
        now,
        now,
      ]
    );
    const row = await db.getFirstAsync<CoupleGoalRow>('SELECT * FROM couple_goals WHERE id = ?', [id]);
    return mapCoupleGoalRow(row as CoupleGoalRow);
  },

  /** Edita nome, alvo, prazo e aparência (vale para os dois: última edição vence). */
  async update(
    db: SQLiteDatabase,
    id: string,
    changes: { name: string; targetAmount: number; targetDate?: string; icon?: string; color?: string }
  ): Promise<void> {
    validate(changes.name, changes.targetAmount);
    await db.runAsync(
      `UPDATE couple_goals
       SET name = ?, target_amount = ?, target_date = ?, icon = COALESCE(?, icon),
           color = COALESCE(?, color), updated_at = ?
       WHERE id = ?`,
      [
        changes.name.trim(),
        roundTo2Decimals(changes.targetAmount),
        changes.targetDate ?? null,
        changes.icon ?? null,
        changes.color ?? null,
        Date.now(),
        id,
      ]
    );
  },

  /**
   * Registra um aporte meu (positivo) ou uma retirada (negativo). Não mexe em
   * saldo de conta: a meta acompanha quanto cada um já separou para ela.
   */
  async addMyContribution(db: SQLiteDatabase, id: string, amount: number): Promise<void> {
    if (!Number.isFinite(amount) || amount === 0) throw new Error('Informe um valor.');
    await db.withTransactionAsync(async () => {
      const row = await db.getFirstAsync<{ my_contributed: number }>(
        'SELECT my_contributed FROM couple_goals WHERE id = ? AND is_deleted = 0',
        [id]
      );
      if (!row) throw new Error('Meta não encontrada.');
      const next = roundTo2Decimals(row.my_contributed + amount);
      if (next < 0) throw new Error('A retirada passa do que você já aportou nesta meta.');
      await db.runAsync('UPDATE couple_goals SET my_contributed = ? WHERE id = ?', [next, id]);
    });
  },

  /** Exclusão lógica: some para os dois depois da próxima sincronização. */
  async softDelete(db: SQLiteDatabase, id: string): Promise<void> {
    await db.runAsync('UPDATE couple_goals SET is_deleted = 1, updated_at = ? WHERE id = ?', [Date.now(), id]);
  },

  toSyncItems(goals: CoupleGoal[]): CoupleGoalSyncItem[] {
    return goals.map((g) => ({
      id: g.id,
      name: g.name,
      targetAmount: g.targetAmount,
      targetDate: g.targetDate,
      icon: g.icon,
      color: g.color,
      senderContributed: g.myContributed,
      createdAt: g.createdAt,
      updatedAt: g.updatedAt,
      isDeleted: g.isDeleted,
    }));
  },

  /**
   * Mescla as metas recebidas do outro aparelho (chamar dentro de transação):
   * - meta nova → cria com o aporte do outro;
   * - existente → o aporte do outro é sempre o que veio; nome/alvo/prazo/exclusão
   *   só mudam se a edição de lá for mais recente.
   * Devolve quantas metas mudaram.
   */
  async mergeFromPartnerWithinTransaction(
    db: SQLiteDatabase,
    items: CoupleGoalSyncItem[]
  ): Promise<number> {
    let changed = 0;
    for (const item of items) {
      if (!item?.id || !item.name || !(item.targetAmount > 0)) continue;
      const local = await db.getFirstAsync<CoupleGoalRow>('SELECT * FROM couple_goals WHERE id = ?', [item.id]);
      const partnerContributed = Math.max(0, roundTo2Decimals(Number(item.senderContributed) || 0));
      if (!local) {
        await db.runAsync(
          `INSERT INTO couple_goals (id, name, target_amount, target_date, icon, color,
             my_contributed, partner_contributed, created_at, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
          [
            item.id,
            item.name,
            item.targetAmount,
            item.targetDate ?? null,
            item.icon || 'heart',
            item.color || '#8B5CF6',
            partnerContributed,
            item.createdAt || Date.now(),
            item.updatedAt || Date.now(),
            item.isDeleted ? 1 : 0,
          ]
        );
        changed++;
        continue;
      }
      const newer = item.updatedAt > local.updated_at;
      if (!newer && local.partner_contributed === partnerContributed) continue;
      await db.runAsync(
        newer
          ? `UPDATE couple_goals SET partner_contributed = ?, name = ?, target_amount = ?, target_date = ?,
               icon = ?, color = ?, updated_at = ?, is_deleted = ? WHERE id = ?`
          : 'UPDATE couple_goals SET partner_contributed = ? WHERE id = ?',
        newer
          ? [
              partnerContributed,
              item.name,
              item.targetAmount,
              item.targetDate ?? null,
              item.icon || local.icon,
              item.color || local.color,
              item.updatedAt,
              item.isDeleted ? 1 : 0,
              item.id,
            ]
          : [partnerContributed, item.id]
      );
      changed++;
    }
    return changed;
  },
};
