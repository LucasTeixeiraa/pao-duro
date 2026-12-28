import { resolveAccount } from '../resolveAccount';

const accounts = [
  { id: 'acc-main', isActive: true },
  { id: 'acc-vale', isActive: true },
  { id: 'acc-itau', isActive: true },
  { id: 'acc-velha', isActive: false },
];
const base = { accounts, manualId: null, paymentChosen: false };

describe('resolveAccount: de qual conta o dinheiro sai', () => {
  it('forma de pagamento que o usuário escolheu manda na conta, mesmo com categoria vinculada', () => {
    const r = resolveAccount({ ...base, paymentAccountId: 'acc-vale', paymentChosen: true, categoryAccountId: 'acc-itau' });
    expect(r).toEqual({ accountId: 'acc-vale', source: 'payment' });
  });

  it('forma só pré-selecionada: a conta da categoria vem antes', () => {
    const r = resolveAccount({ ...base, paymentAccountId: 'acc-main', categoryAccountId: 'acc-itau' });
    expect(r).toEqual({ accountId: 'acc-itau', source: 'category' });
  });

  it('forma pré-selecionada vale quando a categoria não tem conta', () => {
    const r = resolveAccount({ ...base, paymentAccountId: 'acc-vale' });
    expect(r).toEqual({ accountId: 'acc-vale', source: 'payment' });
  });

  it('conta trocada à mão vence tudo', () => {
    const r = resolveAccount({
      ...base, manualId: 'acc-main', paymentAccountId: 'acc-vale', paymentChosen: true, categoryAccountId: 'acc-itau',
    });
    expect(r).toEqual({ accountId: 'acc-main', source: 'manual' });
  });

  it('forma escolhida sem conta padrão cai na categoria e depois na primeira conta ativa', () => {
    expect(resolveAccount({ ...base, paymentChosen: true, categoryAccountId: 'acc-itau' }).accountId).toBe('acc-itau');
    expect(resolveAccount({ ...base, paymentChosen: true })).toEqual({ accountId: 'acc-main', source: 'default' });
  });

  it('vínculo com conta inativa ou apagada é ignorado', () => {
    const r = resolveAccount({ ...base, paymentAccountId: 'acc-velha', paymentChosen: true, categoryAccountId: 'sumiu' });
    expect(r).toEqual({ accountId: 'acc-main', source: 'default' });
  });

  it('sem conta nenhuma', () => {
    expect(resolveAccount({ ...base, accounts: [] })).toEqual({ accountId: null, source: 'default' });
  });
});
