import { frequentChoices, searchChoices } from '../categoryChoices';

const cat = (id: string, name: string, subcategories: string[] = []) => ({ id, name, subcategories });
const categories = [
  cat('c1', 'Alimentação', ['Supermercado', 'Padaria & Café', 'Restaurante']),
  cat('c2', 'Saúde', ['Farmácia', 'Dentista']),
  cat('c3', 'Presentes'),
];

describe('searchChoices', () => {
  const find = (q: string) => searchChoices(categories, q).map((c) => `${c.categoryId}|${c.subcategory ?? ''}`);

  it('ignora acento e maiúsculas', () => {
    expect(find('alimentacao')[0]).toBe('c1|');
    expect(find('FARMACIA')).toEqual(['c2|Farmácia']);
  });

  it('acha pela subcategoria e traz junto as de uma categoria encontrada', () => {
    expect(find('saude')).toEqual(['c2|', 'c2|Farmácia', 'c2|Dentista']);
    expect(find('cafe')).toEqual(['c1|Padaria & Café']);
  });

  it('quem começa com o texto vem antes de quem só contém', () => {
    const list = [cat('a', 'Outros Presentes'), cat('b', 'Presentes')];
    expect(searchChoices(list, 'pres').map((c) => c.categoryId)).toEqual(['b', 'a']);
  });

  it('busca vazia não devolve nada', () => {
    expect(find('  ')).toEqual([]);
  });
});

describe('frequentChoices', () => {
  const tx = (categoryId: string, subcategory: string | undefined, date: string) => ({ categoryId, subcategory, date });
  const txs = [
    tx('c1', 'Restaurante', '2026-12-01T12:00'), tx('c1', 'Restaurante', '2026-12-02T12:00'),
    tx('c1', 'Restaurante', '2026-12-03T12:00'), tx('c2', 'Farmácia', '2026-12-03T12:00'),
    tx('c2', 'Farmácia', '2026-12-04T12:00'), tx('c3', undefined, '2026-12-04T12:00'),
    tx('c1', 'Supermercado', '2026-01-04T12:00'), tx('sumiu', 'X', '2026-12-04T12:00'),
  ];

  it('mais usadas desde a data, da mais para a menos frequente, só de categorias disponíveis', () => {
    expect(frequentChoices(txs, categories, '2026-10-01', 2)).toEqual([
      { categoryId: 'c1', subcategory: 'Restaurante' },
      { categoryId: 'c2', subcategory: 'Farmácia' },
    ]);
  });

  it('subcategoria que não existe mais vira só a categoria', () => {
    expect(frequentChoices([tx('c2', 'Antiga', '2026-12-04')], categories, '2026-10-01', 3)).toEqual([
      { categoryId: 'c2', subcategory: null },
    ]);
  });
});
