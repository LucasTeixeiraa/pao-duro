import { breakpointFor, contentMaxWidth, tabBarMargin } from '../breakpoints';

describe('largura da tela', () => {
  it.each([
    [320, 'compact'],
    [599, 'compact'],
    [600, 'medium'],
    [1023, 'medium'],
    [1024, 'expanded'],
    [2560, 'expanded'],
  ] as const)('%i vira %s', (width, expected) => {
    expect(breakpointFor(width)).toBe(expected);
  });

  it('no celular o conteúdo usa a largura toda', () => {
    expect(contentMaxWidth('compact', false)).toBeUndefined();
    expect(contentMaxWidth('compact', true)).toBeUndefined();
  });

  it('só as telas de duas colunas passam da largura de leitura, e só no computador', () => {
    expect(contentMaxWidth('medium', true)).toBe(contentMaxWidth('medium', false));
    expect(contentMaxWidth('expanded', true)).toBeGreaterThan(contentMaxWidth('expanded', false) ?? 0);
  });

  it('a barra de abas encosta na margem no celular e fica centralizada no tablet', () => {
    expect(tabBarMargin(390)).toBe(16);
    expect(tabBarMargin(768)).toBe(124);
  });
});
