import { getInstallmentCost, projectPurchase } from '../installmentPlan';

describe('getInstallmentCost', () => {
  it('parcela = preço dividido: sem juros', () => {
    expect(getInstallmentCost({ cashCents: 120000, installmentCents: 10000, installments: 12 })).toEqual({
      totalCents: 120000, extraCents: 0, monthlyRatePct: 0,
    });
    // O resto dos centavos não vira "juros"
    expect(getInstallmentCost({ cashCents: 10000, installmentCents: 3334, installments: 3 }).monthlyRatePct).toBe(0);
  });

  it('descobre os juros por mês embutidos na parcela', () => {
    // R$ 1.000 em 12x de R$ 94,56 = 2% ao mês (Tabela Price)
    const cost = getInstallmentCost({ cashCents: 100000, installmentCents: 9456, installments: 12 });
    expect(cost.totalCents).toBe(113472);
    expect(cost.extraCents).toBe(13472);
    expect(cost.monthlyRatePct).toBeCloseTo(2, 1);
  });

  it('desconto à vista também é juro de quem parcela', () => {
    // R$ 1.000 em 10x de R$ 100, ou R$ 900 à vista
    const cost = getInstallmentCost({ cashCents: 90000, installmentCents: 10000, installments: 10 });
    expect(cost.extraCents).toBe(10000);
    expect(cost.monthlyRatePct).toBeCloseTo(1.96, 1);
  });
});

describe('projectPurchase', () => {
  const base = {
    startMonth: '2026-12',
    incomeCents: 500000,
    expenseCents: 400000,
    fixedCents: 150000,
    openInstallments: [{ month: '2027-01', cents: 20000 }, { month: '2027-02', cents: 10000 }],
  };

  it('soma fixas, parcelas abertas e a compra, mês a mês, e diz quando termina', () => {
    const p = projectPurchase({ ...base, installmentCents: 30000, installments: 3 });
    expect(p.months.slice(0, 4)).toEqual([
      { month: '2027-01', beforeCents: 170000, purchaseCents: 30000 },
      { month: '2027-02', beforeCents: 160000, purchaseCents: 30000 },
      { month: '2027-03', beforeCents: 150000, purchaseCents: 30000 },
      { month: '2027-04', beforeCents: 150000, purchaseCents: 0 },
    ]);
    expect(p.lastMonth).toBe('2027-03');
    expect(p.months.length).toBe(6);
    expect(p.peakPct).toBe(40);
  });

  it('cabe com folga, aperta sem folga e não cabe no vermelho', () => {
    // Sobra R$ 1.000 por mês; folga = 10% da renda (R$ 500)
    expect(projectPurchase({ ...base, installmentCents: 50000, installments: 6 })).toMatchObject({ verdict: 'fits', leftoverCents: 50000 });
    expect(projectPurchase({ ...base, installmentCents: 80000, installments: 6 })).toMatchObject({ verdict: 'tight', leftoverCents: 20000 });
    expect(projectPurchase({ ...base, installmentCents: 120000, installments: 6 })).toMatchObject({ verdict: 'no', leftoverCents: -20000 });
  });

  it('sem renda conhecida não dá veredito', () => {
    expect(projectPurchase({ ...base, incomeCents: 0, installmentCents: 1, installments: 2 })).toMatchObject({
      verdict: null, leftoverCents: null, peakPct: null,
    });
  });

  it('mostra no máximo 12 meses, e pelo menos 6', () => {
    expect(projectPurchase({ ...base, installmentCents: 100, installments: 24 }).months).toHaveLength(12);
    expect(projectPurchase({ ...base, installmentCents: 100, installments: 24 }).lastMonth).toBe('2028-12');
  });
});
