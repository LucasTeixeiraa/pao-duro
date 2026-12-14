import { checkTransactionDelete, checkTransactionEdit, LockableTransaction } from '../editLock';

const settled: LockableTransaction = {
  amount: 120.5,
  date: '2026-11-10T12:00',
  classification: 'despesa_variavel',
  accountId: 'acc-1',
  paymentMethodId: 'pm-pix',
  isShared: true,
  paidBy: 'me',
  customMyWeightPct: null,
  settlementId: 'closure-1',
};

describe('checkTransactionEdit', () => {
  it('lançamento num acerto: descrição/categoria podem mudar', () => {
    expect(checkTransactionEdit(settled, { ...settled })).toEqual({ allowed: true, lockedFields: [], warning: null });
  });

  it('valor, data, conta e divisão ficam travados', () => {
    const r = checkTransactionEdit(settled, {
      ...settled,
      amount: 99,
      date: '2026-11-11T12:00',
      accountId: 'acc-2',
      customMyWeightPct: 30,
    });
    expect(r.allowed).toBe(false);
    expect(r.lockedFields).toEqual(['amount', 'date', 'account', 'split']);
  });

  it('desligar a divisão, trocar quem pagou ou o tipo também é travado', () => {
    expect(checkTransactionEdit(settled, { ...settled, isShared: false }).lockedFields).toEqual(['split']);
    expect(checkTransactionEdit(settled, { ...settled, paidBy: 'partner' }).lockedFields).toEqual(['split']);
    expect(checkTransactionEdit(settled, { ...settled, classification: 'receita' }).lockedFields).toEqual([
      'classification',
    ]);
    expect(checkTransactionEdit(settled, { ...settled, paymentMethodId: 'pm-card' }).lockedFields).toEqual([
      'account',
    ]);
  });

  it('diferenças de representação não contam (centavos, undefined × null)', () => {
    expect(
      checkTransactionEdit(settled, { ...settled, amount: 120.50000001, customMyWeightPct: undefined, creditCardId: null })
        .allowed
    ).toBe(true);
  });

  it('fora de acerto pode tudo; mês fechado só avisa', () => {
    const free = { ...settled, settlementId: null };
    expect(checkTransactionEdit(free, { ...free, amount: 1 })).toEqual({ allowed: true, lockedFields: [], warning: null });
    const closed = { ...free, closureId: 'mc-1' };
    expect(checkTransactionEdit(closed, { ...closed, amount: 1 })).toEqual({
      allowed: true, lockedFields: [], warning: 'month_closed',
    });
  });
});

describe('checkTransactionDelete', () => {
  it('não exclui lançamento de um acerto (desfazer o acerto antes)', () => {
    expect(checkTransactionDelete(settled)).toEqual({ allowed: false, reason: 'settled', warning: null });
  });

  it('mês fechado só avisa', () => {
    expect(checkTransactionDelete({ ...settled, settlementId: '', closureId: 'mc-1' })).toEqual({
      allowed: true, warning: 'month_closed',
    });
    expect(checkTransactionDelete({ ...settled, settlementId: undefined })).toEqual({ allowed: true, warning: null });
  });
});
