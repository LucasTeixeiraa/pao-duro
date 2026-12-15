import { parseVoiceLaunch, VoiceCatalog } from '../parseVoiceLaunch';

const catalog: VoiceCatalog = {
  categories: [
    { id: 'ali', name: 'Alimentação', subcategories: ['Supermercado', 'Restaurante', 'Padaria'] },
    { id: 'tra', name: 'Transporte', subcategories: ['Uber', 'Combustível'] },
    { id: 'sal', name: 'Salário', subcategories: [] },
  ],
  paymentMethods: [
    { id: 'deb', name: 'Débito Nubank' },
    { id: 'cre', name: 'Crédito Inter' },
    { id: 'pix', name: 'PIX' },
    { id: 'din', name: 'Dinheiro' },
  ],
};

describe('parseVoiceLaunch', () => {
  it('lê valor, subcategoria e forma de pagamento', () => {
    expect(parseVoiceLaunch('gastei 45 no supermercado no débito', catalog)).toEqual({
      amountCents: 4500,
      direction: 'saida',
      title: 'Supermercado',
      categoryId: 'ali',
      subcategory: 'Supermercado',
      paymentMethodId: 'deb',
    });
  });

  it('aceita centavos com vírgula, R$ e "reais e centavos"', () => {
    expect(parseVoiceLaunch('R$ 45,90 padaria', catalog)?.amountCents).toBe(4590);
    expect(parseVoiceLaunch('paguei 12 reais e 50 centavos de uber', catalog)?.amountCents).toBe(1250);
    expect(parseVoiceLaunch('1.200 no restaurante', catalog)?.amountCents).toBe(120000);
  });

  it('entende entrada e casa categoria sem subcategoria', () => {
    expect(parseVoiceLaunch('recebi 3500 de salário no pix', catalog)).toMatchObject({
      amountCents: 350000,
      direction: 'entrada',
      categoryId: 'sal',
      subcategory: null,
      paymentMethodId: 'pix',
      title: 'Salário',
    });
  });

  it('sem categoria conhecida, o título é o que sobrou da frase', () => {
    expect(parseVoiceLaunch('gastei 30 na farmácia no dinheiro', catalog)).toMatchObject({
      title: 'Farmácia',
      categoryId: null,
      paymentMethodId: 'din',
    });
  });

  it('sem valor, devolve null', () => {
    expect(parseVoiceLaunch('gastei no mercado', catalog)).toBeNull();
    expect(parseVoiceLaunch('', catalog)).toBeNull();
  });

  it('"crédito" casa a forma de crédito, sem confundir com débito', () => {
    expect(parseVoiceLaunch('50 de combustível no crédito', catalog)).toMatchObject({
      paymentMethodId: 'cre',
      categoryId: 'tra',
      subcategory: 'Combustível',
    });
  });
});
