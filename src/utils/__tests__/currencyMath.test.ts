import { toCents } from '../currencyMath';

describe('currencyMath (smoke)', () => {
  it('converte reais em centavos inteiros', () => {
    expect(toCents(10.1)).toBe(1010);
  });
});
