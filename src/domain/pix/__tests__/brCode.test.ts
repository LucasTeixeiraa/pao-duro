import { buildPixCode, crc16, parsePixKey } from '../brCode';

describe('crc16 (CCITT-FALSE)', () => {
  it('bate com o vetor de teste conhecido', () => {
    expect(crc16('123456789')).toBe('29B1');
  });
});

describe('buildPixCode', () => {
  it('sem valor, gera exatamente o exemplo do manual do Banco Central', () => {
    expect(
      buildPixCode({ key: '123e4567-e12b-12d1-a456-426655440000', name: 'Fulano de Tal', city: 'BRASILIA' })
    ).toBe(
      '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D'
    );
  });

  it('com valor e descrição: campo 54 com ponto e duas casas', () => {
    const code = buildPixCode({ key: 'a@b.com', name: 'José da Conceição', amountCents: 123456, description: 'Acerto de dezembro' });
    expect(code).toContain('54071234.56');
    expect(code).toContain('0218Acerto de dezembro');
    // Bancos recusam acento: o nome vai sem
    expect(code).toContain('5917Jose da Conceicao');
    expect(code).toContain('6006BRASIL');
    expect(code.slice(-4)).toBe(crc16(code.slice(0, -4)));
  });

  it('nome com mais de 25 letras é cortado; sem nome, usa um rótulo', () => {
    expect(buildPixCode({ key: 'a@b.com', name: 'x'.repeat(40) })).toContain(`5925${'x'.repeat(25)}6006`);
    expect(buildPixCode({ key: 'a@b.com', name: '  ' })).toContain('5909RECEBEDOR');
  });
});

describe('parsePixKey', () => {
  it('aceita os cinco tipos e devolve no formato do código', () => {
    expect(parsePixKey(' Bia@Exemplo.com ')).toEqual({ type: 'email', key: 'bia@exemplo.com' });
    expect(parsePixKey('529.982.247-25')).toEqual({ type: 'cpf', key: '52998224725' });
    expect(parsePixKey('11.222.333/0001-81')).toEqual({ type: 'cnpj', key: '11222333000181' });
    expect(parsePixKey('(11) 98765-4321')).toEqual({ type: 'phone', key: '+5511987654321' });
    expect(parsePixKey('+55 11 98765-4321')).toEqual({ type: 'phone', key: '+5511987654321' });
    expect(parsePixKey('123E4567-E12B-12D1-A456-426655440000')).toEqual({
      type: 'random', key: '123e4567-e12b-12d1-a456-426655440000',
    });
  });

  it('11 dígitos com CPF válido é CPF; senão, celular', () => {
    expect(parsePixKey('52998224725')?.type).toBe('cpf');
    expect(parsePixKey('11987654321')?.type).toBe('phone');
  });

  it('recusa o que não é chave', () => {
    for (const bad of ['', 'abc', '111.111.111-11', 'a@b', '11.222.333/0001-82', '1234', '(11) 8765-4321']) {
      expect(parsePixKey(bad)).toBeNull();
    }
  });
});
