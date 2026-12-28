import { roundTo2Decimals } from '../utils/currencyMath';

export type SplitRuleMode = 'proportional' | 'fixed';

/** Regra "sempre do casal" para uma categoria (subcategory '') ou subcategoria. */
export interface CoupleSplitRule {
  id: string;
  categoryId: string;
  /** '' = vale para a categoria inteira */
  subcategory: string;
  mode: SplitRuleMode;
  /** Minha parte em % (só no modo fixo) */
  myPct: number | null;
}

export interface ResolvedSplitRule {
  ruleId: string;
  mode: SplitRuleMode;
  myPct: number;
  /** true = percentual fixo da regra; false = acompanha a proporção das rendas do mês */
  custom: boolean;
  scope: 'subcategory' | 'category';
}

/**
 * Quem mexeu no switch "Dividir esta despesa" neste lançamento:
 * null = ninguém (vale a regra), 'template' = Favoritos/Repetir, 'manual' = o usuário.
 */
export type SplitSource = 'template' | 'manual' | null;

const clampPct = (value: number): number => Math.max(0, Math.min(100, roundTo2Decimals(value)));

/**
 * Regra que vale para a categoria/subcategoria escolhida no Lançar.
 * A da subcategoria vence a da categoria inteira; categoria inativa não dispara regra.
 */
export function resolveSplitRule(
  rules: CoupleSplitRule[],
  target: { categoryId: string; subcategory?: string; categoryActive?: boolean },
  proportionalMyPct: number
): ResolvedSplitRule | null {
  if (target.categoryActive === false) return null;
  const sub = target.subcategory ?? '';
  const ofCategory = rules.filter((r) => r.categoryId === target.categoryId);
  const bySub = sub ? ofCategory.find((r) => r.subcategory === sub) : undefined;
  const rule = bySub ?? ofCategory.find((r) => r.subcategory === '');
  if (!rule) return null;
  const scope = bySub ? 'subcategory' : 'category';
  if (rule.mode === 'fixed' && rule.myPct !== null && Number.isFinite(rule.myPct)) {
    return { ruleId: rule.id, mode: 'fixed', myPct: clampPct(rule.myPct), custom: true, scope };
  }
  return {
    ruleId: rule.id,
    mode: 'proportional',
    myPct: clampPct(proportionalMyPct),
    custom: false,
    scope,
  };
}

export interface SplitState {
  isShared: boolean;
  /** true = percentual próprio (grava custom_*_weight_pct); false = proporção do mês */
  edited: boolean;
  myPct: number;
  /** Ligado pela regra (selo "pela regra" no Lançar) */
  byRule: boolean;
}

/**
 * Estado efetivo do switch "Dividir" no Lançar. Enquanto ninguém mexeu no switch
 * (source null), a regra da categoria/subcategoria decide; Favoritos/Repetir e a
 * escolha manual nunca são sobrescritos. Derivado (sem efeito), então trocar de
 * categoria desfaz sozinho o que a regra anterior tinha ligado.
 */
export function deriveSplitState(input: {
  source: SplitSource;
  canSplit: boolean;
  rule: ResolvedSplitRule | null;
  manual: { isShared: boolean; edited: boolean; myPct: number };
  defaultMyPct: number;
  /** Casal com uma renda só: o gasto já nasce como da casa, sem percentual */
  singleIncome?: boolean;
}): SplitState {
  const { source, canSplit, rule, manual, defaultMyPct, singleIncome } = input;
  if (singleIncome) {
    const isShared = canSplit && (source === null || manual.isShared);
    return { isShared, edited: false, myPct: defaultMyPct, byRule: false };
  }
  if (source !== null) {
    const edited = manual.isShared && manual.edited;
    return {
      isShared: manual.isShared,
      edited,
      myPct: edited ? manual.myPct : defaultMyPct,
      byRule: false,
    };
  }
  if (canSplit && rule) {
    return { isShared: true, edited: rule.custom, myPct: rule.myPct, byRule: true };
  }
  return { isShared: false, edited: false, myPct: defaultMyPct, byRule: false };
}
