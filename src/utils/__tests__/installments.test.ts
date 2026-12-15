import { splitInstallmentCents } from '../currencyMath';

describe('splitInstallmentCents (regra do resto)', () => {
  it('põe o centavo que sobra na primeira parcela', () => {
    expect(splitInstallmentCents(10000, 3)).toEqual([3334, 3333, 3333]);
  });

  it('a soma das parcelas é sempre o total', () => {
    for (const [total, n] of [[9999, 7], [1, 3], [123457, 12]]) {
      const parts = splitInstallmentCents(total, n);
      expect(parts).toHaveLength(n);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it('divisão exata não cria resto', () => {
    expect(splitInstallmentCents(1200, 4)).toEqual([300, 300, 300, 300]);
  });
});
