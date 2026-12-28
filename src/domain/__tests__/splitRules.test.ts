import { CoupleSplitRule, deriveSplitState, resolveSplitRule } from '../splitRules';

const rules: CoupleSplitRule[] = [
  { id: 'r-moradia', categoryId: 'cat-moradia', subcategory: '', mode: 'proportional', myPct: null },
  { id: 'r-mercado', categoryId: 'cat-alimentacao', subcategory: 'Mercado', mode: 'fixed', myPct: 50 },
  { id: 'r-alim', categoryId: 'cat-alimentacao', subcategory: '', mode: 'fixed', myPct: 33.3333 },
];

describe('resolveSplitRule', () => {
  it('regra da subcategoria vence a da categoria inteira', () => {
    const r = resolveSplitRule(rules, { categoryId: 'cat-alimentacao', subcategory: 'Mercado' }, 60);
    expect(r).toEqual({ ruleId: 'r-mercado', mode: 'fixed', myPct: 50, custom: true, scope: 'subcategory' });
  });

  it('sem regra da subcategoria, vale a da categoria inteira (percentual fixo com 2 casas)', () => {
    const r = resolveSplitRule(rules, { categoryId: 'cat-alimentacao', subcategory: 'Restaurante' }, 60);
    expect(r).toEqual({ ruleId: 'r-alim', mode: 'fixed', myPct: 33.33, custom: true, scope: 'category' });
  });

  it('proporcional usa o peso das rendas do mês e não fixa o percentual', () => {
    const r = resolveSplitRule(rules, { categoryId: 'cat-moradia', subcategory: 'Aluguel' }, 61.237);
    expect(r).toEqual({ ruleId: 'r-moradia', mode: 'proportional', myPct: 61.24, custom: false, scope: 'category' });
  });

  it('sem regra para a categoria devolve null', () => {
    expect(resolveSplitRule(rules, { categoryId: 'cat-lazer', subcategory: 'Cinema' }, 50)).toBeNull();
  });

  it('categoria inativa não dispara regra', () => {
    expect(
      resolveSplitRule(rules, { categoryId: 'cat-moradia', subcategory: 'Aluguel', categoryActive: false }, 50)
    ).toBeNull();
  });

  it('percentual fixo fora de 0–100 é limitado', () => {
    const odd: CoupleSplitRule[] = [
      { id: 'x', categoryId: 'c', subcategory: '', mode: 'fixed', myPct: 140 },
    ];
    expect(resolveSplitRule(odd, { categoryId: 'c' }, 50)?.myPct).toBe(100);
  });

  it('regra fixa sem percentual cai no proporcional', () => {
    const odd: CoupleSplitRule[] = [
      { id: 'x', categoryId: 'c', subcategory: '', mode: 'fixed', myPct: null },
    ];
    expect(resolveSplitRule(odd, { categoryId: 'c' }, 45)).toEqual({
      ruleId: 'x', mode: 'proportional', myPct: 45, custom: false, scope: 'category',
    });
  });
});

describe('deriveSplitState (switch "Dividir" no Lançar)', () => {
  const moradia = resolveSplitRule(rules, { categoryId: 'cat-moradia' }, 60);
  const mercado = resolveSplitRule(rules, { categoryId: 'cat-alimentacao', subcategory: 'Mercado' }, 60);
  const untouched = { isShared: false, edited: false, myPct: 60 };

  it('lançamento novo, regra proporcional: liga e acompanha a proporção do mês', () => {
    expect(
      deriveSplitState({ source: null, canSplit: true, rule: moradia, manual: untouched, defaultMyPct: 60 })
    ).toEqual({ isShared: true, edited: false, myPct: 60, byRule: true });
  });

  it('lançamento novo, regra fixa: liga com o percentual da regra', () => {
    expect(
      deriveSplitState({ source: null, canSplit: true, rule: mercado, manual: untouched, defaultMyPct: 60 })
    ).toEqual({ isShared: true, edited: true, myPct: 50, byRule: true });
  });

  it('Favoritos/Repetir (template) nunca são sobrescritos pela regra', () => {
    expect(
      deriveSplitState({ source: 'template', canSplit: true, rule: mercado, manual: untouched, defaultMyPct: 60 })
    ).toEqual({ isShared: false, edited: false, myPct: 60, byRule: false });
    expect(
      deriveSplitState({
        source: 'template', canSplit: true, rule: mercado,
        manual: { isShared: true, edited: true, myPct: 70 }, defaultMyPct: 60,
      })
    ).toEqual({ isShared: true, edited: true, myPct: 70, byRule: false });
  });

  it('casal com uma renda só: todo gasto novo já é da casa, sem percentual nem regra', () => {
    const base = { canSplit: true, rule: mercado, manual: untouched, defaultMyPct: 60, singleIncome: true };
    expect(deriveSplitState({ ...base, source: null })).toMatchObject({ isShared: true, edited: false, byRule: false });
    // Desligado na mão (gasto só meu) e atalho de um gasto pessoal: valem
    expect(deriveSplitState({ ...base, source: 'manual' }).isShared).toBe(false);
    expect(deriveSplitState({ ...base, source: 'template' }).isShared).toBe(false);
    // Atalho de um gasto antigo dividido 70/30: continua da casa, sem o percentual
    const template = { ...base, source: 'template' as const, manual: { isShared: true, edited: true, myPct: 70 } };
    expect(deriveSplitState(template)).toMatchObject({ isShared: true, edited: false });
    expect(deriveSplitState({ ...base, source: null, canSplit: false }).isShared).toBe(false);
  });

  it('desligar no switch vale só para aquele lançamento (escolha manual vence)', () => {
    expect(
      deriveSplitState({ source: 'manual', canSplit: true, rule: moradia, manual: untouched, defaultMyPct: 60 })
    ).toEqual({ isShared: false, edited: false, myPct: 60, byRule: false });
  });

  it('categoria sem regra: fica desligado', () => {
    expect(
      deriveSplitState({ source: null, canSplit: true, rule: null, manual: untouched, defaultMyPct: 60 })
    ).toEqual({ isShared: false, edited: false, myPct: 60, byRule: false });
  });

  it('sem poder dividir (receita, transferência, sem casal): regra não liga', () => {
    expect(
      deriveSplitState({ source: null, canSplit: false, rule: moradia, manual: untouched, defaultMyPct: 60 })
    ).toEqual({ isShared: false, edited: false, myPct: 60, byRule: false });
  });

  it('percentual manual só vale com o switch ligado e editado', () => {
    expect(
      deriveSplitState({
        source: 'manual', canSplit: true, rule: null,
        manual: { isShared: true, edited: false, myPct: 10 }, defaultMyPct: 60,
      })
    ).toEqual({ isShared: true, edited: false, myPct: 60, byRule: false });
  });
});
