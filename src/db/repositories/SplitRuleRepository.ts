import { SQLiteDatabase } from 'expo-sqlite';
import { CoupleSplitRule, SplitRuleMode } from '../../domain/splitRules';
import { roundTo2Decimals } from '../../utils/currencyMath';

interface SplitRuleRow {
  id: string;
  category_id: string;
  subcategory: string;
  mode: SplitRuleMode;
  my_pct: number | null;
}

export interface SplitRuleInput {
  categoryId: string;
  /** '' = categoria inteira */
  subcategory: string;
  mode: SplitRuleMode;
  myPct: number | null;
}

const mapRow = (r: SplitRuleRow): CoupleSplitRule => ({
  id: r.id,
  categoryId: r.category_id,
  subcategory: r.subcategory ?? '',
  mode: r.mode,
  myPct: r.my_pct,
});

/** Proporcional não guarda percentual; fixo guarda com 2 casas, entre 0 e 100. */
const normalizePct = (mode: SplitRuleMode, myPct: number | null): number | null => {
  if (mode !== 'fixed') return null;
  if (myPct === null || !Number.isFinite(myPct)) throw new Error('Informe o percentual da regra.');
  return Math.max(0, Math.min(100, roundTo2Decimals(myPct)));
};

/** Regras "sempre do casal" (v14). Não sincronizam: cada aparelho tem as suas. */
export const SplitRuleRepository = {
  async getAll(db: SQLiteDatabase): Promise<CoupleSplitRule[]> {
    const rows = await db.getAllAsync<SplitRuleRow>(
      'SELECT id, category_id, subcategory, mode, my_pct FROM couple_split_rules ORDER BY created_at ASC'
    );
    return rows.map(mapRow);
  },

  /** Cria ou atualiza a regra do escopo (categoria + subcategoria). */
  async upsert(db: SQLiteDatabase, input: SplitRuleInput): Promise<CoupleSplitRule> {
    const subcategory = input.subcategory.trim();
    const myPct = normalizePct(input.mode, input.myPct);
    const now = Date.now();
    const id = `split-${now}-${Math.random().toString(36).slice(2, 8)}`;
    await db.runAsync(
      `INSERT INTO couple_split_rules (id, category_id, subcategory, mode, my_pct, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(category_id, subcategory) DO UPDATE
       SET mode = excluded.mode, my_pct = excluded.my_pct, updated_at = excluded.updated_at`,
      [id, input.categoryId, subcategory, input.mode, myPct, now, now]
    );
    const row = await db.getFirstAsync<SplitRuleRow>(
      'SELECT id, category_id, subcategory, mode, my_pct FROM couple_split_rules WHERE category_id = ? AND subcategory = ?',
      [input.categoryId, subcategory]
    );
    if (!row) throw new Error('Não foi possível salvar a regra.');
    return mapRow(row);
  },

  async remove(db: SQLiteDatabase, id: string): Promise<void> {
    await db.runAsync('DELETE FROM couple_split_rules WHERE id = ?', [id]);
  },

  /**
   * Mescla de categorias: as regras da origem vão para o destino; se o destino já
   * tem regra no mesmo escopo, a dele vence. Chamar dentro de transação.
   */
  async moveToCategory(db: SQLiteDatabase, sourceId: string, targetId: string): Promise<void> {
    await db.runAsync(
      `DELETE FROM couple_split_rules
       WHERE category_id = ?
         AND subcategory IN (SELECT subcategory FROM couple_split_rules WHERE category_id = ?)`,
      [sourceId, targetId]
    );
    await db.runAsync('UPDATE couple_split_rules SET category_id = ? WHERE category_id = ?', [
      targetId,
      sourceId,
    ]);
  },
};
