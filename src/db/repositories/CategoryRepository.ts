import { SQLiteDatabase } from 'expo-sqlite';
import { Category, CategoryClassification } from '../../types';
import { findDuplicate, normalizeText } from '../../utils/text';
import { TECHNICAL_CATEGORY_IDS } from '../schema';
import { SplitRuleRepository } from './SplitRuleRepository';

interface CategoryRow {
  id: string;
  name: string;
  classification: CategoryClassification;
  icon: string;
  color: string;
  budget_limit: number | null;
  favorite_subcategory: string | null;
  display_order: number;
  include_in_couple_income: number | null;
  account_id: string | null;
  is_active: number | null;
}

interface SubcategoryRow {
  category_id: string;
  name: string;
  display_order: number;
}

/** Renomeação de subcategoria: o histórico (lançamentos, fixas, regras) acompanha o novo nome. */
export interface SubcategoryRename {
  from: string;
  to: string;
}

const TECHNICAL_PLACEHOLDERS = TECHNICAL_CATEGORY_IDS.map(() => '?').join(', ');

/** Limpa a lista de subcategorias e recusa nomes vazios ou repetidos. */
function cleanSubcategories(list: string[] | undefined): string[] {
  const cleaned = (list ?? []).map((s) => s.trim()).filter((s) => s.length > 0);
  const duplicate = findDuplicate(cleaned);
  if (duplicate) {
    throw new Error(`A subcategoria "${duplicate}" aparece mais de uma vez.`);
  }
  return cleaned;
}

/** Nome de categoria é único entre as do usuário (ativas ou inativas), sem diferenciar acento/maiúsculas. */
async function assertUniqueName(db: SQLiteDatabase, name: string, ignoreId?: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('O nome da categoria é obrigatório.');
  const rows = await db.getAllAsync<{ id: string; name: string; is_active: number }>(
    `SELECT id, name, is_active FROM categories WHERE id NOT IN (${TECHNICAL_PLACEHOLDERS})`,
    TECHNICAL_CATEGORY_IDS
  );
  const key = normalizeText(trimmed);
  const clash = rows.find((r) => r.id !== ignoreId && normalizeText(r.name) === key);
  if (clash) {
    throw new Error(
      clash.is_active === 0
        ? `Já existe a categoria "${clash.name}" (inativa). Reative-a em vez de criar outra.`
        : `Já existe uma categoria chamada "${clash.name}".`
    );
  }
}

async function writeSubcategories(db: SQLiteDatabase, categoryId: string, list: string[]): Promise<void> {
  await db.runAsync('DELETE FROM category_subcategories WHERE category_id = ?', [categoryId]);
  for (let i = 0; i < list.length; i++) {
    await db.runAsync(
      'INSERT INTO category_subcategories (category_id, name, display_order) VALUES (?, ?, ?)',
      [categoryId, list[i], i]
    );
  }
}

/**
 * Aplica as renomeações no histórico em duas fases (nome temporário → nome final),
 * para que trocas como A↔B não se misturem. Chamar dentro de transação.
 */
async function applySubcategoryRenames(
  db: SQLiteDatabase,
  categoryId: string,
  renames: SubcategoryRename[]
): Promise<void> {
  const valid = renames.filter((r) => r.from && r.to && r.from !== r.to);
  if (valid.length === 0) return;
  const tables = ['transactions', 'fixed_expenses', 'category_rules', 'couple_split_rules'];
  const temp = (i: number) => `\u0000rename-${i}`;
  for (const phase of [0, 1]) {
    for (let i = 0; i < valid.length; i++) {
      const from = phase === 0 ? valid[i].from : temp(i);
      const to = phase === 0 ? temp(i) : valid[i].to;
      for (const table of tables) {
        await db.runAsync(
          `UPDATE ${table} SET subcategory = ? WHERE category_id = ? AND subcategory = ?`,
          [to, categoryId, from]
        );
      }
    }
  }
}

export const CategoryRepository = {
  /**
   * Categorias do usuário em ordem de exibição (ativas e inativas).
   * As categorias técnicas (transferência, ajuste de saldo) nunca entram.
   */
  async getAll(db: SQLiteDatabase): Promise<Category[]> {
    const categoryRows = await db.getAllAsync<CategoryRow>(
      `SELECT id, name, classification, icon, color, budget_limit, favorite_subcategory, display_order,
              include_in_couple_income, account_id, is_active
       FROM categories
       WHERE id NOT IN (${TECHNICAL_PLACEHOLDERS})
       ORDER BY display_order ASC, name ASC`,
      TECHNICAL_CATEGORY_IDS
    );

    if (categoryRows.length === 0) {
      return [];
    }

    const subcategoryRows = await db.getAllAsync<SubcategoryRow>(
      'SELECT category_id, name, display_order FROM category_subcategories ORDER BY display_order ASC, id ASC'
    );

    const subcategoriesByCategoryId = new Map<string, string[]>();
    for (const sub of subcategoryRows) {
      const list = subcategoriesByCategoryId.get(sub.category_id) || [];
      list.push(sub.name);
      subcategoriesByCategoryId.set(sub.category_id, list);
    }

    return categoryRows.map((row) => ({
      id: row.id,
      name: row.name,
      classification: row.classification,
      icon: row.icon,
      color: row.color,
      subcategories: subcategoriesByCategoryId.get(row.id) || [],
      favoriteSubcategory: row.favorite_subcategory ?? undefined,
      budgetLimit: row.budget_limit !== null ? row.budget_limit : undefined,
      order: row.display_order,
      accountId: row.account_id ?? undefined,
      includeInCoupleIncome: row.include_in_couple_income !== 0,
      isActive: row.is_active !== 0,
    }));
  },

  async insert(
    db: SQLiteDatabase,
    cat: Omit<Category, 'id' | 'order'> & { id?: string; order?: number }
  ): Promise<Category> {
    const id =
      cat.id || `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const subcategories = cleanSubcategories(cat.subcategories);
    await assertUniqueName(db, cat.name);

    let order = cat.order;
    if (order === undefined) {
      // Vai para o fim da lista do usuário (as técnicas ficam fora da conta)
      const maxOrderRow = await db.getFirstAsync<{ max_order: number | null }>(
        `SELECT MAX(display_order) as max_order FROM categories WHERE id NOT IN (${TECHNICAL_PLACEHOLDERS})`,
        TECHNICAL_CATEGORY_IDS
      );
      order = (maxOrderRow?.max_order ?? -1) + 1;
    }

    const newCategory: Category = {
      id,
      name: cat.name.trim(),
      classification: cat.classification,
      icon: cat.icon,
      color: cat.color,
      subcategories,
      favoriteSubcategory: cat.favoriteSubcategory,
      budgetLimit: cat.budgetLimit,
      order,
      accountId: cat.accountId,
      includeInCoupleIncome: cat.includeInCoupleIncome ?? true,
      isActive: true,
    };

    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `INSERT INTO categories (id, name, classification, icon, color, budget_limit, favorite_subcategory, display_order, include_in_couple_income, account_id, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          newCategory.id,
          newCategory.name,
          newCategory.classification,
          newCategory.icon,
          newCategory.color,
          newCategory.budgetLimit ?? null,
          newCategory.favoriteSubcategory ?? null,
          newCategory.order,
          newCategory.includeInCoupleIncome === false ? 0 : 1,
          newCategory.accountId ?? null,
        ]
      );
      await writeSubcategories(db, newCategory.id, subcategories);
    });

    return newCategory;
  },

  /**
   * Atualiza a categoria. `renames` leva junto o histórico das subcategorias renomeadas
   * (lançamentos, despesas fixas e regras de auto-categorização) e a favorita.
   */
  async update(
    db: SQLiteDatabase,
    cat: Category,
    renames: SubcategoryRename[] = []
  ): Promise<Category> {
    const subcategories = cleanSubcategories(cat.subcategories);
    await assertUniqueName(db, cat.name, cat.id);

    // A favorita acompanha a renomeação e some se a subcategoria foi removida
    let favorite = cat.favoriteSubcategory;
    const favRename = renames.find((r) => r.from === favorite);
    if (favRename) favorite = favRename.to;
    if (favorite && !subcategories.includes(favorite)) favorite = undefined;

    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `UPDATE categories
         SET name = ?, classification = ?, icon = ?, color = ?, budget_limit = ?, favorite_subcategory = ?, display_order = ?,
             include_in_couple_income = COALESCE(?, include_in_couple_income)
         WHERE id = ?`,
        [
          cat.name.trim(),
          cat.classification,
          cat.icon,
          cat.color,
          cat.budgetLimit ?? null,
          favorite ?? null,
          cat.order,
          cat.includeInCoupleIncome === undefined ? null : cat.includeInCoupleIncome ? 1 : 0,
          cat.id,
        ]
      );
      // O vínculo com a conta só muda quando a chave `accountId` é enviada
      // (undefined explícito desfaz o vínculo; objeto sem a chave mantém o atual).
      if ('accountId' in cat) {
        await db.runAsync('UPDATE categories SET account_id = ? WHERE id = ?', [
          cat.accountId ?? null,
          cat.id,
        ]);
      }
      await writeSubcategories(db, cat.id, subcategories);
      await applySubcategoryRenames(db, cat.id, renames);
    });

    return { ...cat, name: cat.name.trim(), subcategories, favoriteSubcategory: favorite };
  },

  /**
   * Inativa ou reativa a categoria. Não existe exclusão: a categoria inativa
   * some dos lançamentos e filtros, mas continua no histórico e nos relatórios.
   */
  async setActive(db: SQLiteDatabase, id: string, active: boolean): Promise<void> {
    if (TECHNICAL_CATEGORY_IDS.includes(id)) return;
    await db.runAsync('UPDATE categories SET is_active = ? WHERE id = ?', [active ? 1 : 0, id]);
  },

  /**
   * Mescla `sourceId` em `targetId` (receita com receita; despesas fixas e
   * variáveis entre si), tudo numa transação. Os lançamentos mantêm o próprio tipo.
   * - subcategorias da origem entram no destino (nomes iguais sem acento/maiúsculas
   *   viram a grafia do destino, inclusive no histórico);
   * - lançamentos, despesas fixas, regras e cartões passam para o destino;
   * - o teto do destino é mantido (herda o da origem se não tiver);
   * - a origem fica inativa e vazia (categorias nunca são excluídas).
   * Devolve quantos lançamentos foram movidos.
   */
  async merge(db: SQLiteDatabase, sourceId: string, targetId: string): Promise<number> {
    if (sourceId === targetId) throw new Error('Escolha duas categorias diferentes.');
    if (TECHNICAL_CATEGORY_IDS.includes(sourceId) || TECHNICAL_CATEGORY_IDS.includes(targetId)) {
      throw new Error('Esta categoria é do sistema e não pode ser mesclada.');
    }
    let moved = 0;
    await db.withTransactionAsync(async () => {
      const [source, target] = await Promise.all([
        db.getFirstAsync<CategoryRow>('SELECT * FROM categories WHERE id = ?', [sourceId]),
        db.getFirstAsync<CategoryRow>('SELECT * FROM categories WHERE id = ?', [targetId]),
      ]);
      if (!source || !target) throw new Error('Categoria não encontrada.');
      // Despesa fixa ↔ variável pode (cada lançamento guarda o próprio tipo); receita só com receita
      if ((source.classification === 'receita') !== (target.classification === 'receita')) {
        throw new Error('Não dá para mesclar uma categoria de receita com uma de despesa.');
      }

      const subsOf = async (id: string) =>
        (
          await db.getAllAsync<{ name: string }>(
            'SELECT name FROM category_subcategories WHERE category_id = ? ORDER BY display_order ASC, id ASC',
            [id]
          )
        ).map((r) => r.name);
      const merged = await subsOf(targetId);
      const byKey = new Map(merged.map((n) => [normalizeText(n), n]));
      for (const name of await subsOf(sourceId)) {
        const existing = byKey.get(normalizeText(name));
        if (existing === undefined) {
          merged.push(name);
          byKey.set(normalizeText(name), name);
        } else if (existing !== name) {
          // Mesma subcategoria com outra grafia: o histórico da origem adota a do destino
          await db.runAsync(
            'UPDATE transactions SET subcategory = ? WHERE category_id = ? AND subcategory = ?',
            [existing, sourceId, name]
          );
          await db.runAsync(
            'UPDATE fixed_expenses SET subcategory = ? WHERE category_id = ? AND subcategory = ?',
            [existing, sourceId, name]
          );
          await db.runAsync(
            'UPDATE category_rules SET subcategory = ? WHERE category_id = ? AND subcategory = ?',
            [existing, sourceId, name]
          );
          await db.runAsync(
            'UPDATE couple_split_rules SET subcategory = ? WHERE category_id = ? AND subcategory = ?',
            [existing, sourceId, name]
          );
        }
      }
      await writeSubcategories(db, targetId, merged);

      const result = await db.runAsync(
        `UPDATE transactions
         SET category_id = ?, category_name = ?, category_icon = ?, category_color = ?
         WHERE category_id = ?`,
        [targetId, target.name, target.icon, target.color, sourceId]
      );
      moved = result.changes;
      await db.runAsync(
        `UPDATE fixed_expenses
         SET category_id = ?, category_name = ?, category_icon = ?, category_color = ?
         WHERE category_id = ?`,
        [targetId, target.name, target.icon, target.color, sourceId]
      );
      await db.runAsync(
        'UPDATE category_rules SET category_id = ?, category_name = ? WHERE category_id = ?',
        [targetId, target.name, sourceId]
      );
      await SplitRuleRepository.moveToCategory(db, sourceId, targetId);
      if (target.budget_limit == null && source.budget_limit != null) {
        await db.runAsync('UPDATE categories SET budget_limit = ? WHERE id = ?', [
          source.budget_limit,
          targetId,
        ]);
      }
      await db.runAsync(
        `UPDATE categories SET is_active = 0, budget_limit = NULL, favorite_subcategory = NULL
         WHERE id = ?`,
        [sourceId]
      );
      await db.runAsync('DELETE FROM category_subcategories WHERE category_id = ?', [sourceId]);
    });
    return moved;
  },

  /** Quantos lançamentos usam a categoria (mostrado ao inativar). */
  async countTransactions(db: SQLiteDatabase, id: string): Promise<number> {
    const row = await db.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM transactions WHERE category_id = ?',
      [id]
    );
    return row?.n ?? 0;
  },

  /**
   * Troca a posição de duas categorias (setas ↑/↓). Só as duas linhas mudam;
   * se a ordem tiver empates, renumera tudo uma vez antes.
   */
  async swapOrder(db: SQLiteDatabase, idA: string, idB: string): Promise<void> {
    await db.withTransactionAsync(async () => {
      const rows = await db.getAllAsync<{ id: string; display_order: number }>(
        `SELECT id, display_order FROM categories
         WHERE id NOT IN (${TECHNICAL_PLACEHOLDERS})
         ORDER BY display_order ASC, name ASC`,
        TECHNICAL_CATEGORY_IDS
      );
      const a = rows.find((r) => r.id === idA);
      const b = rows.find((r) => r.id === idB);
      if (!a || !b) return;
      const orders = new Set(rows.map((r) => r.display_order));
      if (orders.size !== rows.length) {
        for (let i = 0; i < rows.length; i++) {
          await db.runAsync('UPDATE categories SET display_order = ? WHERE id = ?', [i, rows[i].id]);
          rows[i].display_order = i;
        }
      }
      await db.runAsync('UPDATE categories SET display_order = ? WHERE id = ?', [b.display_order, a.id]);
      await db.runAsync('UPDATE categories SET display_order = ? WHERE id = ?', [a.display_order, b.id]);
    });
  },

  /** Move pela posição na lista completa do usuário (compatibilidade). */
  async reorder(db: SQLiteDatabase, fromIndex: number, toIndex: number): Promise<void> {
    const categories = await this.getAll(db);
    if (
      fromIndex < 0 ||
      fromIndex >= categories.length ||
      toIndex < 0 ||
      toIndex >= categories.length
    ) {
      return;
    }

    const reordered = [...categories];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    await db.withTransactionAsync(async () => {
      for (let i = 0; i < reordered.length; i++) {
        await db.runAsync(
          'UPDATE categories SET display_order = ? WHERE id = ?',
          [i, reordered[i].id]
        );
      }
    });
  },

  async reorderSubcategories(
    db: SQLiteDatabase,
    categoryId: string,
    fromIndex: number,
    toIndex: number
  ): Promise<void> {
    const subcategoryRows = await db.getAllAsync<SubcategoryRow>(
      'SELECT category_id, name, display_order FROM category_subcategories WHERE category_id = ? ORDER BY display_order ASC, id ASC',
      [categoryId]
    );

    if (
      fromIndex < 0 ||
      fromIndex >= subcategoryRows.length ||
      toIndex < 0 ||
      toIndex >= subcategoryRows.length
    ) {
      return;
    }

    const reordered = subcategoryRows.map((r) => r.name);
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    await db.withTransactionAsync(async () => {
      await writeSubcategories(db, categoryId, reordered);
    });
  },

  async setFavoriteSubcategory(
    db: SQLiteDatabase,
    categoryId: string,
    subcategory?: string
  ): Promise<void> {
    await db.runAsync(
      'UPDATE categories SET favorite_subcategory = ? WHERE id = ?',
      [subcategory ?? null, categoryId]
    );
  },

  async bulkInsert(
    db: SQLiteDatabase,
    categories: Category[]
  ): Promise<void> {
    await db.withTransactionAsync(async () => {
      for (let i = 0; i < categories.length; i++) {
        const cat = categories[i];
        const order = cat.order !== undefined ? cat.order : i;
        await db.runAsync(
          `INSERT OR REPLACE INTO categories (id, name, classification, icon, color, budget_limit, favorite_subcategory, display_order, include_in_couple_income, account_id, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            cat.id,
            cat.name,
            cat.classification,
            cat.icon,
            cat.color,
            cat.budgetLimit ?? null,
            cat.favoriteSubcategory ?? null,
            order,
            (cat.includeInCoupleIncome ?? cat.id !== 'cat-reembolsos') ? 1 : 0,
            cat.accountId ?? null,
            cat.isActive === false ? 0 : 1,
          ]
        );
        await writeSubcategories(db, cat.id, cat.subcategories ?? []);
      }
    });
  },
};
