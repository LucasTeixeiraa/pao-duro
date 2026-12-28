import { normalizeText } from '../../utils/text';

/** Uma escolha de categoria pronta para gravar: categoria inteira ou com subcategoria. */
export interface CategoryChoice {
  categoryId: string;
  subcategory: string | null;
}

interface ChoosableCategory {
  id: string;
  name: string;
  subcategories: string[];
}

/** 0 = começa com o texto; 1 = alguma palavra começa; 2 = só contém; null = não tem. */
function rank(text: string, query: string): number | null {
  const at = text.indexOf(query);
  if (at < 0) return null;
  if (at === 0) return 0;
  return text.includes(` ${query}`) ? 1 : 2;
}

/**
 * Busca numa lista só de categorias e subcategorias, sem ligar para acento e
 * maiúsculas. Categoria encontrada pelo nome traz todas as subcategorias dela.
 */
export function searchChoices(categories: ChoosableCategory[], query: string): CategoryChoice[] {
  const wanted = normalizeText(query);
  if (!wanted) return [];
  const groups: { score: number; choices: CategoryChoice[] }[] = [];
  for (const category of categories) {
    const own = rank(normalizeText(category.name), wanted);
    if (own !== null) {
      groups.push({
        score: own,
        choices: [null, ...category.subcategories].map((subcategory) => ({ categoryId: category.id, subcategory })),
      });
      continue;
    }
    for (const subcategory of category.subcategories) {
      const score = rank(normalizeText(subcategory), wanted);
      if (score !== null) groups.push({ score, choices: [{ categoryId: category.id, subcategory }] });
    }
  }
  // sort é estável: dentro da mesma nota vale a ordem das categorias do usuário
  return groups.sort((a, b) => a.score - b.score).flatMap((g) => g.choices);
}

/** As combinações mais usadas desde `since` (YYYY-MM-DD), só entre as categorias dadas. */
export function frequentChoices(
  transactions: { categoryId: string; subcategory?: string | null; date: string }[],
  categories: ChoosableCategory[],
  since: string,
  limit: number
): CategoryChoice[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const counts = new Map<string, { choice: CategoryChoice; count: number }>();
  for (const tx of transactions) {
    const category = byId.get(tx.categoryId);
    if (!category || tx.date.slice(0, 10) < since) continue;
    const subcategory = tx.subcategory && category.subcategories.includes(tx.subcategory) ? tx.subcategory : null;
    const key = `${category.id}|${subcategory ?? ''}`;
    const entry = counts.get(key);
    if (entry) entry.count++;
    else counts.set(key, { choice: { categoryId: category.id, subcategory }, count: 1 });
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((e) => e.choice);
}
