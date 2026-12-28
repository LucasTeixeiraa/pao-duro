import type { Category, CreditCard, PaymentMethod, Transaction } from '../../../types';
import { buildEditedTransaction, EditDraft, isCreditDraft } from '../editTransaction';

const category = { id: 'c1', name: 'Lazer', icon: 'movie', color: '#111', classification: 'despesa_variavel', subcategories: ['Cinema'] } as Category;
const salary = { ...category, id: 'c2', name: 'Salário', classification: 'receita' } as Category;
const card = { id: 'k1', name: 'Cartão', isActive: true } as CreditCard;
const pix = { id: 'pm-pix', name: 'PIX' } as PaymentMethod;
const credit = { id: 'pm-cred', name: 'Cartão de Crédito' } as PaymentMethod;

const base: Transaction = {
  id: 't1', title: 'Cinema', amount: 40, date: '2026-12-10T20:00', classification: 'despesa_variavel',
  categoryId: 'c1', categoryName: 'Lazer', categoryIcon: 'movie', categoryColor: '#111', createdAt: 1,
} as Transaction;

const draftOf = (tx: Transaction, over: Partial<EditDraft> = {}): EditDraft => ({
  title: tx.title, cents: Math.round(Math.abs(tx.amount) * 100), dateTime: tx.date, classification: tx.classification,
  category, subcategory: tx.subcategory, paymentMethodId: tx.paymentMethodId, paymentMethod: null,
  accountId: tx.accountId, destinationId: tx.destinationAccountId, card: tx.creditCardId ? card : undefined,
  hasActiveCard: true, isShared: Boolean(tx.isShared), tags: [], receiptUri: undefined, ...over,
});

describe('buildEditedTransaction', () => {
  it('mudar só o nome não inventa forma de pagamento nem conta', () => {
    const updated = buildEditedTransaction(base, draftOf(base, { title: 'Cinema com amigos' }));
    expect(updated).toMatchObject({ title: 'Cinema com amigos', amount: 40 });
    expect(updated.paymentMethodId).toBeUndefined();
    expect(updated.accountId).toBeUndefined();
  });

  it('compra no cartão continua na fatura mesmo se a forma de pagamento foi excluída', () => {
    const tx = { ...base, creditCardId: 'k1', paymentMethodId: 'apagada', paymentMethodName: 'Crédito antigo' };
    const updated = buildEditedTransaction(tx, draftOf(tx, { title: 'Outro nome', hasActiveCard: false }));
    expect(updated.creditCardId).toBe('k1');
    expect(updated.accountId).toBeUndefined();
    expect(updated.paymentMethodName).toBe('Crédito antigo');
  });

  it('do crédito para o Pix: sai da fatura e entra na conta escolhida', () => {
    const tx = { ...base, creditCardId: 'k1', paymentMethodId: 'pm-cred', paymentMethodName: credit.name };
    const updated = buildEditedTransaction(tx, draftOf(tx, { paymentMethodId: 'pm-pix', paymentMethod: pix, accountId: 'a1' }));
    expect(updated).toMatchObject({ accountId: 'a1', paymentMethodId: 'pm-pix', paymentMethodName: 'PIX' });
    expect(updated.creditCardId).toBeUndefined();
  });

  it('do Pix para o crédito: vai para a fatura e larga a conta; sem cartão ativo, não', () => {
    const tx = { ...base, accountId: 'a1', paymentMethodId: 'pm-pix' };
    const draft = draftOf(tx, { paymentMethodId: 'pm-cred', paymentMethod: credit, card });
    expect(buildEditedTransaction(tx, draft)).toMatchObject({ creditCardId: 'k1', accountId: undefined });
    expect(isCreditDraft(tx, { ...draft, hasActiveCard: false })).toBe(false);
  });

  it('receita nunca fica dividida nem no cartão', () => {
    const tx = { ...base, isShared: true, paidBy: 'me' as const };
    const updated = buildEditedTransaction(tx, draftOf(tx, { classification: 'receita', category: salary, paymentMethod: credit, paymentMethodId: 'pm-cred' }));
    expect(updated).toMatchObject({ isShared: false, paidBy: undefined, creditCardId: undefined, categoryId: 'c2' });
  });

  it('ajuste mantém o sinal; transferência só muda contas, valor, data e nome', () => {
    const adjust = { ...base, classification: 'ajuste_saldo' as const, amount: -10, accountId: 'a1' };
    expect(buildEditedTransaction(adjust, draftOf(adjust, { cents: 2550 })).amount).toBe(-25.5);
    const transfer = { ...base, classification: 'transferencia_interna' as const, accountId: 'a1', destinationAccountId: 'a2' };
    const updated = buildEditedTransaction(transfer, draftOf(transfer, { destinationId: 'a3', category: salary, title: ' ' }));
    expect(updated).toMatchObject({ destinationAccountId: 'a3', categoryId: 'c1', title: 'Cinema' });
  });

  it('gasto da casa: guarda a origem do dinheiro; deixando de ser da casa, a origem some', () => {
    const tx: Transaction = { ...base, isShared: true, paidBy: 'me', houseFunding: 'house' };
    expect(buildEditedTransaction(tx, draftOf(tx, { houseFunding: 'received', accountId: 'a1' }))).toMatchObject({
      isShared: true, houseFunding: 'received', accountId: 'a1',
    });
    const mine = buildEditedTransaction(tx, draftOf(tx, { houseFunding: 'house', isShared: false }));
    expect(mine).toMatchObject({ isShared: false, paidBy: undefined });
    expect(mine.houseFunding).toBeUndefined();
  });

  it('gasto dividido antigo não vira gasto da casa ao editar', () => {
    const tx: Transaction = { ...base, isShared: true, paidBy: 'partner', customMyWeightPct: 40 };
    const updated = buildEditedTransaction(tx, draftOf(tx, { title: 'Outro' }));
    expect(updated).toMatchObject({ isShared: true, paidBy: 'partner', customMyWeightPct: 40 });
    expect(updated.houseFunding).toBeUndefined();
  });

  it('viagem ou evento: entra, sai e some se o lançamento virar receita', () => {
    const tx = { ...base, eventId: 'e1' };
    expect(buildEditedTransaction(tx, draftOf(tx, { eventId: 'e1' })).eventId).toBe('e1');
    expect(buildEditedTransaction(base, draftOf(base, { eventId: 'e2' })).eventId).toBe('e2');
    expect(buildEditedTransaction(tx, draftOf(tx, { eventId: undefined })).eventId).toBeUndefined();
    expect(
      buildEditedTransaction(tx, draftOf(tx, { eventId: 'e1', classification: 'receita', category: salary })).eventId
    ).toBeUndefined();
  });
});
