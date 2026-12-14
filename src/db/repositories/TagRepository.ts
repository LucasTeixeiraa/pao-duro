import { SQLiteDatabase } from 'expo-sqlite';
import { Tag } from '../../types';

interface TagRow {
  id: string;
  name: string;
  color: string;
  icon: string;
  created_at: number;
  usage_count: number;
  total_amount: number | null;
}

export const TagRepository = {
  async getAll(
    db: SQLiteDatabase,
    dateRange?: { startDate: string; endDate: string }
  ): Promise<Tag[]> {
    let query = `
      SELECT 
        t.id, t.name, t.color, t.icon, t.created_at,
        COUNT(tt.transaction_id) as usage_count,
        COALESCE(SUM(tx.amount), 0) as total_amount
      FROM tags t
      LEFT JOIN transaction_tags tt ON tt.tag_id = t.id
      LEFT JOIN transactions tx ON tx.id = tt.transaction_id
    `;
    const params: (string | number)[] = [];

    if (dateRange) {
      query += ` AND tx.date >= ? AND tx.date <= ?`;
      params.push(dateRange.startDate, dateRange.endDate);
    }

    query += `
      GROUP BY t.id, t.name, t.color, t.icon, t.created_at
      ORDER BY usage_count DESC, t.name ASC
    `;

    const rows = await db.getAllAsync<TagRow>(query, params);

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      color: r.color,
      icon: r.icon,
      createdAt: r.created_at,
      usageCount: r.usage_count,
      totalAmount: r.total_amount ?? 0,
    }));
  },

  async insert(
    db: SQLiteDatabase,
    name: string,
    color: string = '#6366F1',
    icon: string = 'pricetag-outline'
  ): Promise<Tag> {
    const cleanName = name.replace(/^#/, '').trim();
    const id = `tag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = Date.now();

    await db.runAsync(
      `INSERT OR REPLACE INTO tags (id, name, color, icon, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [id, cleanName, color, icon, now]
    );

    return {
      id,
      name: cleanName,
      color,
      icon,
      createdAt: now,
      usageCount: 0,
      totalAmount: 0,
    };
  },

  async delete(db: SQLiteDatabase, id: string): Promise<void> {
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM transaction_tags WHERE tag_id = ?', [id]);
      await db.runAsync('DELETE FROM tags WHERE id = ?', [id]);
    });
  },

  async getTagsForTransaction(
    db: SQLiteDatabase,
    transactionId: string
  ): Promise<string[]> {
    const rows = await db.getAllAsync<{ name: string }>(
      `SELECT t.name 
       FROM tags t
       JOIN transaction_tags tt ON tt.tag_id = t.id
       WHERE tt.transaction_id = ?
       ORDER BY t.name ASC`,
      [transactionId]
    );
    return rows.map((r) => r.name);
  },

  async setTagsForTransaction(
    db: SQLiteDatabase,
    transactionId: string,
    tagNames: string[]
  ): Promise<void> {
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        'DELETE FROM transaction_tags WHERE transaction_id = ?',
        [transactionId]
      );

      for (const rawName of tagNames) {
        const cleanName = rawName.replace(/^#/, '').trim();
        if (!cleanName) continue;

        // Garante que a tag existe na tabela tags
        let tag = await db.getFirstAsync<{ id: string }>(
          'SELECT id FROM tags WHERE name = ? COLLATE NOCASE',
          [cleanName]
        );

        if (!tag) {
          const newId = `tag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          await db.runAsync(
            'INSERT INTO tags (id, name, color, icon, created_at) VALUES (?, ?, ?, ?, ?)',
            [newId, cleanName, '#6366F1', 'pricetag-outline', Date.now()]
          );
          tag = { id: newId };
        }

        await db.runAsync(
          'INSERT OR IGNORE INTO transaction_tags (transaction_id, tag_id) VALUES (?, ?)',
          [transactionId, tag.id]
        );
      }
    });
  },

  async getExpensesByTag(
    db: SQLiteDatabase,
    monthKey?: string
  ): Promise<{ tag: Tag; amount: number; count: number }[]> {
    interface ResultRow {
      id: string;
      name: string;
      color: string;
      icon: string;
      created_at: number;
      amount: number;
      count: number;
    }

    let query = `
      SELECT 
        t.id, t.name, t.color, t.icon, t.created_at,
        COALESCE(SUM(tx.amount), 0) as amount,
        COUNT(tx.id) as count
      FROM tags t
      JOIN transaction_tags tt ON tt.tag_id = t.id
      JOIN transactions tx ON tx.id = tt.transaction_id
    `;
    const params: string[] = [];

    if (monthKey) {
      query += " WHERE substr(tx.date, 1, 7) = ? AND tx.classification IN ('despesa_fixa', 'despesa_variavel')";
      params.push(monthKey);
    } else {
      query += " WHERE tx.classification IN ('despesa_fixa', 'despesa_variavel')";
    }

    query += ' GROUP BY t.id, t.name, t.color, t.icon, t.created_at ORDER BY amount DESC';

    const rows = await db.getAllAsync<ResultRow>(query, params);

    return rows.map((r) => ({
      tag: {
        id: r.id,
        name: r.name,
        color: r.color,
        icon: r.icon,
        createdAt: r.created_at,
      },
      amount: r.amount,
      count: r.count,
    }));
  },

  async getExpensesByTagRange(
    db: SQLiteDatabase,
    startDate: string,
    endDate: string
  ): Promise<{ tag: Tag; amount: number; count: number }[]> {
    interface ResultRow {
      id: string;
      name: string;
      color: string;
      icon: string;
      created_at: number;
      amount: number;
      count: number;
    }

    const endBound = endDate.includes('T') ? endDate : `${endDate}T23:59`;
    const rows = await db.getAllAsync<ResultRow>(
      `SELECT 
         t.id, t.name, t.color, t.icon, t.created_at,
         COALESCE(SUM(tx.amount), 0) as amount,
         COUNT(tx.id) as count
       FROM tags t
       JOIN transaction_tags tt ON tt.tag_id = t.id
       JOIN transactions tx ON tx.id = tt.transaction_id
       WHERE tx.date >= ? AND tx.date <= ? AND tx.classification IN ('despesa_fixa', 'despesa_variavel')
       GROUP BY t.id, t.name, t.color, t.icon, t.created_at
       ORDER BY amount DESC`,
      [startDate, endBound]
    );

    return rows.map((r) => ({
      tag: {
        id: r.id,
        name: r.name,
        color: r.color,
        icon: r.icon,
        createdAt: r.created_at,
      },
      amount: r.amount,
      count: r.count,
    }));
  },
};
