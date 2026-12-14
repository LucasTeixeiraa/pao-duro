import { SQLiteDatabase } from 'expo-sqlite';
import { PaymentMethod } from '../../types';

interface PaymentMethodRow {
  id: string;
  name: string;
  icon: string;
  color: string;
  is_favorite: number;
  display_order: number;
  account_id?: string | null;
}

export const PaymentMethodRepository = {
  async getAll(db: SQLiteDatabase): Promise<PaymentMethod[]> {
    const rows = await db.getAllAsync<PaymentMethodRow>(
      'SELECT id, name, icon, color, is_favorite, display_order, account_id FROM payment_methods ORDER BY display_order ASC, name ASC'
    );

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      icon: r.icon,
      color: r.color,
      isFavorite: r.is_favorite === 1,
      order: r.display_order,
      accountId: r.account_id ?? undefined,
    }));
  },

  async insert(
    db: SQLiteDatabase,
    pm: Omit<PaymentMethod, 'id' | 'order'> & { id?: string; order?: number }
  ): Promise<PaymentMethod> {
    const id =
      pm.id || `pm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    let order = pm.order;
    if (order === undefined) {
      const maxOrderRow = await db.getFirstAsync<{ max_order: number | null }>(
        'SELECT MAX(display_order) as max_order FROM payment_methods'
      );
      order = maxOrderRow?.max_order !== null && maxOrderRow?.max_order !== undefined
        ? maxOrderRow.max_order + 1
        : 0;
    }

    const newPM: PaymentMethod = {
      id,
      name: pm.name,
      icon: pm.icon,
      color: pm.color,
      isFavorite: pm.isFavorite ?? false,
      order,
      accountId: pm.accountId,
    };

    await db.runAsync(
      `INSERT INTO payment_methods (id, name, icon, color, is_favorite, display_order, account_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        newPM.id,
        newPM.name,
        newPM.icon,
        newPM.color,
        newPM.isFavorite ? 1 : 0,
        newPM.order,
        newPM.accountId ?? null,
      ]
    );

    return newPM;
  },

  async update(db: SQLiteDatabase, pm: PaymentMethod): Promise<void> {
    await db.runAsync(
      `UPDATE payment_methods
       SET name = ?, icon = ?, color = ?, is_favorite = ?, display_order = ?, account_id = ?
       WHERE id = ?`,
      [
        pm.name,
        pm.icon,
        pm.color,
        pm.isFavorite ? 1 : 0,
        pm.order,
        pm.accountId ?? null,
        pm.id,
      ]
    );
  },

  async delete(db: SQLiteDatabase, id: string): Promise<void> {
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM payment_methods WHERE id = ?', [id]);

      // Re-indexa ordem
      const remaining = await db.getAllAsync<{ id: string }>(
        'SELECT id FROM payment_methods ORDER BY display_order ASC, name ASC'
      );
      for (let i = 0; i < remaining.length; i++) {
        await db.runAsync(
          'UPDATE payment_methods SET display_order = ? WHERE id = ?',
          [i, remaining[i].id]
        );
      }
    });
  },

  async setFavorite(db: SQLiteDatabase, id: string): Promise<void> {
    await db.withTransactionAsync(async () => {
      await db.runAsync('UPDATE payment_methods SET is_favorite = 0');
      await db.runAsync(
        'UPDATE payment_methods SET is_favorite = 1 WHERE id = ?',
        [id]
      );
    });
  },

  async reorder(
    db: SQLiteDatabase,
    fromIndex: number,
    toIndex: number
  ): Promise<void> {
    const methods = await this.getAll(db);
    if (
      fromIndex < 0 ||
      fromIndex >= methods.length ||
      toIndex < 0 ||
      toIndex >= methods.length
    ) {
      return;
    }

    const reordered = [...methods];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    await db.withTransactionAsync(async () => {
      for (let i = 0; i < reordered.length; i++) {
        await db.runAsync(
          'UPDATE payment_methods SET display_order = ? WHERE id = ?',
          [i, reordered[i].id]
        );
      }
    });
  },

  async bulkInsert(
    db: SQLiteDatabase,
    methods: PaymentMethod[]
  ): Promise<void> {
    await db.withTransactionAsync(async () => {
      for (let i = 0; i < methods.length; i++) {
        const pm = methods[i];
        const order = pm.order !== undefined ? pm.order : i;
        await db.runAsync(
          `INSERT OR REPLACE INTO payment_methods (id, name, icon, color, is_favorite, display_order, account_id)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            pm.id,
            pm.name,
            pm.icon,
            pm.color,
            pm.isFavorite ? 1 : 0,
            order,
            pm.accountId ?? null,
          ]
        );
      }
    });
  },
};
