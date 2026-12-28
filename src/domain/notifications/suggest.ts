import { CategoryRule, TransactionClassification } from '../../types';
import { isExpenseClassification } from '../../utils/classification';
import { normalizeText } from '../../utils/text';
import { CoupleSplitRule, resolveSplitRule } from '../splitRules';
import { NotificationIntent } from './types';

export interface MerchantHistory {
  merchantNorm: string;
  categoryId: string;
  subcategory: string | null;
  count: number;
}

export interface CategorySuggestion {
  categoryId: string;
  subcategory: string | null;
}

/** Categoria de despesa só para saída; de receita só para entrada. */
function fitsIntent(intent: NotificationIntent, classification: string | undefined): boolean {
  if (!classification) return false; // categoria inativa ou apagada
  if (intent === 'entrada') return classification === 'receita';
  return isExpenseClassification(classification as TransactionClassification);
}

/**
 * Categoria sugerida: o histórico do mesmo estabelecimento vence as regras
 * aprendidas (`category_rules`). Transferência própria e pagamento de fatura não
 * têm categoria comum: ficam para a revisão.
 *
 * @param classes classificação de cada categoria ATIVA, por id
 */
export function suggestCategory(
  item: { merchantNorm: string; intent: NotificationIntent },
  rules: CategoryRule[],
  history: MerchantHistory[],
  classes: Map<string, string>
): CategorySuggestion | null {
  if (item.intent === 'transferencia_propria' || item.intent === 'pagamento_fatura') return null;
  if (!item.merchantNorm) return null;
  const fits = (categoryId: string) => fitsIntent(item.intent, classes.get(categoryId));

  const fromHistory = history
    .filter((h) => h.merchantNorm === item.merchantNorm && fits(h.categoryId))
    .sort((a, b) => b.count - a.count)[0];
  if (fromHistory) return { categoryId: fromHistory.categoryId, subcategory: fromHistory.subcategory ?? null };

  // Mesmo critério do Lançar (CategoryRulesRepository.match), sobre texto normalizado
  const fromRule = rules
    .map((r) => ({ rule: r, pattern: normalizeText(r.pattern) }))
    .filter(({ rule, pattern }) => pattern && item.merchantNorm.includes(pattern) && fits(rule.categoryId))
    .sort((a, b) => b.rule.matchCount - a.rule.matchCount || b.pattern.length - a.pattern.length)[0];
  if (fromRule) return { categoryId: fromRule.rule.categoryId, subcategory: fromRule.rule.subcategory ?? null };

  return null;
}

/**
 * Divisão e revisão: com o casal pareado, uma regra de divisão (item 22) marca o
 * item como compartilhado e exige revisão; transferência própria e pagamento de
 * fatura sempre passam pela revisão; entrada nunca é compartilhada.
 */
export function resolveReview(input: {
  intent: NotificationIntent;
  categoryId: string | null;
  subcategory: string | null;
  coupleLinked: boolean;
  splitRules: CoupleSplitRule[];
  /** Casal com uma renda só: todo gasto já entra como da casa */
  singleIncome?: boolean;
}): { isShared: boolean; requiresReview: boolean } {
  if (input.intent === 'transferencia_propria' || input.intent === 'pagamento_fatura') {
    return { isShared: false, requiresReview: true };
  }
  if (input.intent === 'entrada' || !input.coupleLinked) return { isShared: false, requiresReview: false };
  if (input.singleIncome) return { isShared: true, requiresReview: false };
  if (!input.categoryId) return { isShared: false, requiresReview: false };
  // O percentual não importa aqui: só se existe regra para a categoria/subcategoria
  const rule = resolveSplitRule(
    input.splitRules,
    { categoryId: input.categoryId, subcategory: input.subcategory ?? undefined },
    50
  );
  return rule ? { isShared: true, requiresReview: true } : { isShared: false, requiresReview: false };
}
