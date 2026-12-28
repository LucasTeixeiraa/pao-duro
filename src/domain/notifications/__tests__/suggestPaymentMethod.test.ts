import { suggestPaymentMethod } from '../suggestPaymentMethod';

const methods = [
  { id: 'pix', name: 'PIX', accountId: 'acc-main', isFavorite: true },
  { id: 'deb', name: 'Cartão de Débito', accountId: 'acc-main', isFavorite: false },
  { id: 'cred', name: 'Cartão de Crédito', accountId: null, isFavorite: false },
  { id: 'vale', name: 'Swile Voucher', accountId: 'acc-vale', isFavorite: false },
];
const item = { intent: 'compra' as const, modality: null, accountId: null, creditCardId: null };

describe('suggestPaymentMethod', () => {
  it('compra no crédito usa a forma de crédito', () => {
    expect(suggestPaymentMethod({ ...item, modality: 'credito', creditCardId: 'card' }, methods)).toBe('cred');
  });
  it('Pix enviado ou recebido usa a forma Pix', () => {
    expect(suggestPaymentMethod({ ...item, intent: 'saida_pix_ted', modality: 'conta', accountId: 'acc-main' }, methods)).toBe('pix');
    expect(suggestPaymentMethod({ ...item, intent: 'entrada', modality: 'conta', accountId: 'acc-main' }, methods)).toBe('pix');
  });
  it('débito usa a forma de débito', () => {
    expect(suggestPaymentMethod({ ...item, modality: 'debito', accountId: 'acc-main' }, methods)).toBe('deb');
  });
  it('vale usa a forma ligada à conta do vale, qualquer que seja o nome dela', () => {
    expect(suggestPaymentMethod({ ...item, modality: 'voucher', accountId: 'acc-vale' }, methods)).toBe('vale');
  });
  it('conta identificada sem forma ligada a ela fica sem sugestão, em vez de chutar', () => {
    expect(suggestPaymentMethod({ ...item, modality: 'total', accountId: 'acc-outra' }, methods)).toBeNull();
  });
  it('Pix de uma conta que não é a da forma Pix ainda é Pix', () => {
    expect(suggestPaymentMethod({ ...item, intent: 'saida_pix_ted', modality: 'conta', accountId: 'acc-outra' }, methods)).toBe('pix');
  });
});
