import { inboxItemState, readyIds } from '../inboxView';
import { InboxItem } from '../types';

const item = (over: Partial<InboxItem> = {}): InboxItem => ({
  id: 'n1',
  rawHash: 'h',
  sourcePackage: 'com.nu.production',
  institution: 'nubank',
  modality: 'debito',
  intent: 'compra',
  amountCents: 1000,
  merchant: 'MERCADO',
  merchantNorm: 'mercado',
  lastDigits: null,
  occurredAt: 1,
  rawText: 't',
  status: 'pending',
  accountId: 'acc-1',
  creditCardId: null,
  paymentMethodId: null,
  categoryId: 'cat-1',
  subcategory: null,
  isShared: false,
  requiresReview: false,
  duplicateOfTxId: null,
  mergedIntoId: null,
  transactionId: null,
  approvalBatchId: null,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

describe('inboxItemState', () => {
  it('segue a ordem da aprovação: manual, categoria, conta, revisão, pronto', () => {
    expect(inboxItemState(item({ intent: 'pagamento_fatura', requiresReview: true }))).toBe('manual');
    expect(inboxItemState(item({ intent: 'transferencia_propria' }))).toBe('manual');
    expect(inboxItemState(item({ categoryId: null, requiresReview: true }))).toBe('sem_categoria');
    expect(inboxItemState(item({ accountId: null }))).toBe('sem_conta');
    expect(inboxItemState(item({ accountId: null, creditCardId: 'card-1' }))).toBe('pronto');
    expect(inboxItemState(item({ isShared: true, requiresReview: true }))).toBe('revisar');
    expect(inboxItemState(item())).toBe('pronto');
  });

  it('entrada no cartão ainda precisa de conta', () => {
    expect(inboxItemState(item({ intent: 'entrada', accountId: null, creditCardId: 'card-1' }))).toBe('sem_conta');
  });

  it('readyIds devolve só os prontos', () => {
    expect(readyIds([item({ id: 'a' }), item({ id: 'b', requiresReview: true }), item({ id: 'c', categoryId: null })])).toEqual(['a']);
  });
});
