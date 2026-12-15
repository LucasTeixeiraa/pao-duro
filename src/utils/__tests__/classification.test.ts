import { canRepeatToday } from '../classification';
import { Transaction } from '../../types';

const base: Transaction = {
  id: 'tx-1',
  title: 'Padaria',
  amount: 12.5,
  date: '2026-12-01T08:00',
  classification: 'despesa_variavel',
  categoryId: 'cat-1',
  categoryName: 'Mercado',
  categoryIcon: 'cart',
  categoryColor: '#10B981',
  createdAt: 0,
};

describe('canRepeatToday', () => {
  it.each(['despesa_variavel', 'despesa_fixa', 'receita'] as const)(
    'permite repetir %s comum',
    (classification) => {
      expect(canRepeatToday({ ...base, classification })).toBe(true);
    }
  );

  it.each(['ajuste_saldo', 'pagamento_fatura', 'transferencia_interna'] as const)(
    'não repete %s (dobraria saldo ou fatura)',
    (classification) => {
      expect(canRepeatToday({ ...base, classification })).toBe(false);
    }
  );

  it('não repete acerto do casal, lançamento de fechamento nem parcela', () => {
    expect(canRepeatToday({ ...base, settlementId: 'st-1' })).toBe(false);
    expect(canRepeatToday({ ...base, closureId: 'cl-1' })).toBe(false);
    expect(canRepeatToday({ ...base, installmentGroupId: 'g-1' })).toBe(false);
  });
});
