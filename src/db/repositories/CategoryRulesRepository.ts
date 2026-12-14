import { SQLiteDatabase } from 'expo-sqlite';
import { CategoryRule } from '../../types';

interface RuleRow {
  id: string;
  pattern: string;
  category_id: string;
  category_name: string;
  subcategory: string | null;
  payment_method_id: string | null;
  payment_method_name: string | null;
  match_count: number;
  last_used_at: number;
}

let cachedRules: CategoryRule[] | null = null;

const mapRuleRow = (r: RuleRow): CategoryRule => ({
  id: r.id,
  pattern: r.pattern,
  categoryId: r.category_id,
  categoryName: r.category_name,
  subcategory: r.subcategory ?? undefined,
  paymentMethodId: r.payment_method_id ?? undefined,
  paymentMethodName: r.payment_method_name ?? undefined,
  matchCount: r.match_count,
  lastUsedAt: r.last_used_at,
});

export const CategoryRulesRepository = {
  invalidateCache(): void {
    cachedRules = null;
  },

  async getAll(db: SQLiteDatabase): Promise<CategoryRule[]> {
    const rows = await db.getAllAsync<RuleRow>(
      'SELECT * FROM category_rules ORDER BY match_count DESC, last_used_at DESC'
    );

    const mapped = rows.map(mapRuleRow);
    cachedRules = mapped;
    return mapped;
  },

  /**
   * Tenta encontrar uma correspondência inteligente para o texto digitado
   * utilizando cache ordenado em memória para evitar table scans por tecla.
   */
  async match(
    db: SQLiteDatabase,
    title: string
  ): Promise<CategoryRule | null> {
    const cleanTitle = title.trim().toLowerCase();
    if (cleanTitle.length < 2) return null;

    if (!cachedRules) {
      await this.getAll(db);
    }

    const rules = cachedRules || [];
    const found = rules.find(
      (r) => cleanTitle.includes(r.pattern) || r.pattern.startsWith(cleanTitle)
    );
    return found ?? null;
  },

  /**
   * Aprende automaticamente com uma transação concluída pelo usuário
   */
  async learn(
    db: SQLiteDatabase,
    title: string,
    categoryId: string,
    categoryName: string,
    subcategory?: string,
    paymentMethodId?: string,
    paymentMethodName?: string
  ): Promise<void> {
    const clean = title.trim().toLowerCase();
    if (clean.length < 3) return;

    // Extrai o primeiro token significativo (ex: "ifood", "uber", "smartfit")
    const words = clean.split(/\s+/).filter((w) => w.length >= 3);
    const pattern = words[0] || clean;

    const existing = await db.getFirstAsync<{ id: string; match_count: number }>(
      'SELECT id, match_count FROM category_rules WHERE pattern = ?',
      [pattern]
    );

    const now = Date.now();
    if (existing) {
      await db.runAsync(
        `UPDATE category_rules 
         SET category_id = ?, category_name = ?, subcategory = ?,
             payment_method_id = ?, payment_method_name = ?,
             match_count = match_count + 1, last_used_at = ?
         WHERE id = ?`,
        [
          categoryId,
          categoryName,
          subcategory ?? null,
          paymentMethodId ?? null,
          paymentMethodName ?? null,
          now,
          existing.id,
        ]
      );
    } else {
      const newId = `rule-${now}-${Math.random().toString(36).slice(2, 6)}`;
      await db.runAsync(
        `INSERT INTO category_rules (
           id, pattern, category_id, category_name, subcategory,
           payment_method_id, payment_method_name, match_count, last_used_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          newId,
          pattern,
          categoryId,
          categoryName,
          subcategory ?? null,
          paymentMethodId ?? null,
          paymentMethodName ?? null,
          now,
        ]
      );
    }

    cachedRules = null;
  },

  async delete(db: SQLiteDatabase, id: string): Promise<void> {
    await db.runAsync('DELETE FROM category_rules WHERE id = ?', [id]);
    cachedRules = null;
  },
};
