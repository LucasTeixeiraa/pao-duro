import { SQLiteDatabase } from 'expo-sqlite';
import { HouseBudget, houseCategoryKey, HOUSE_TOTAL_KEY } from '../../domain/household';
import { roundTo2Decimals } from '../../utils/currencyMath';

interface HouseBudgetRow {
  key: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  updated_at: number;
  is_deleted: number;
}

/** Teto no arquivo do casal e no backup: inclui os removidos, para a remoção também viajar. */
export interface HouseBudgetSyncItem extends HouseBudget {
  isDeleted: boolean;
}

export type HouseBudgetInput =
  /** Teto geral da casa */
  | { amount: number; categoryName?: undefined }
  | { amount: number; categoryName: string; icon: string; color: string };

const mapRow = (r: HouseBudgetRow): HouseBudgetSyncItem => ({
  key: r.key,
  name: r.name,
  icon: r.icon,
  color: r.color,
  amount: r.amount,
  updatedAt: r.updated_at,
  isDeleted: r.is_deleted === 1,
});

async function upsert(db: SQLiteDatabase, b: HouseBudgetSyncItem): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO house_budgets (key, name, icon, color, amount, updated_at, is_deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [b.key, b.name, b.icon || 'home', b.color || '#8B5CF6', roundTo2Decimals(b.amount), b.updatedAt, b.isDeleted ? 1 : 0]
  );
}

const isValidItem = (b: HouseBudgetSyncItem | null | undefined): b is HouseBudgetSyncItem =>
  Boolean(b?.key && b.name) && Number.isFinite(b?.amount) && Number.isFinite(b?.updatedAt);

export const HouseBudgetRepository = {
  /** Tetos em vigor: o geral primeiro, depois as categorias em ordem alfabética. */
  async getAll(db: SQLiteDatabase): Promise<HouseBudget[]> {
    const rows = await db.getAllAsync<HouseBudgetRow>(
      `SELECT * FROM house_budgets WHERE is_deleted = 0 ORDER BY key != '${HOUSE_TOTAL_KEY}', name COLLATE NOCASE`
    );
    return rows.map(mapRow).map(({ isDeleted: _deleted, ...budget }) => budget);
  },

  async getAllIncludingDeleted(db: SQLiteDatabase): Promise<HouseBudgetSyncItem[]> {
    return (await db.getAllAsync<HouseBudgetRow>('SELECT * FROM house_budgets ORDER BY key')).map(mapRow);
  },

  /** Cria ou troca um teto. Vale para os dois aparelhos: a última edição vence. */
  async save(db: SQLiteDatabase, input: HouseBudgetInput): Promise<void> {
    if (!(input.amount > 0)) throw new Error('O teto precisa ser maior que zero.');
    const isTotal = input.categoryName === undefined;
    const key = isTotal ? HOUSE_TOTAL_KEY : houseCategoryKey(input.categoryName);
    await upsert(db, {
      key,
      name: isTotal ? 'Total da casa' : input.categoryName.trim(),
      icon: isTotal ? 'home' : input.icon,
      color: isTotal ? '#8B5CF6' : input.color,
      amount: input.amount,
      updatedAt: await this.nextStamp(db, key),
      isDeleted: false,
    });
  },

  async remove(db: SQLiteDatabase, key: string): Promise<void> {
    await db.runAsync('UPDATE house_budgets SET is_deleted = 1, updated_at = ? WHERE key = ?', [
      await this.nextStamp(db, key),
      key,
    ]);
  },

  /** Sempre depois da última edição conhecida, mesmo com o relógio atrasado. */
  async nextStamp(db: SQLiteDatabase, key: string): Promise<number> {
    const row = await db.getFirstAsync<{ updated_at: number }>('SELECT updated_at FROM house_budgets WHERE key = ?', [key]);
    return Math.max(Date.now(), (row?.updated_at ?? 0) + 1);
  },

  /** Chamar dentro de transação. Devolve quantos tetos mudaram. */
  async mergeFromPartnerWithinTransaction(db: SQLiteDatabase, items: HouseBudgetSyncItem[]): Promise<number> {
    let changed = 0;
    for (const item of items) {
      if (!isValidItem(item)) continue;
      const local = await db.getFirstAsync<{ updated_at: number }>(
        'SELECT updated_at FROM house_budgets WHERE key = ?',
        [item.key]
      );
      if (local && item.updatedAt <= local.updated_at) continue;
      await upsert(db, item);
      changed++;
    }
    return changed;
  },

  /** Restauração de backup: a tabela já foi limpa. Chamar dentro de transação. */
  async restoreWithinTransaction(db: SQLiteDatabase, items: HouseBudgetSyncItem[]): Promise<void> {
    for (const item of items) if (isValidItem(item)) await upsert(db, item);
  },
};
