/** Vínculo conta/cartão, fusão Wallet ↔ emissor, possível duplicado e sugestões. */
import { matchAccount, AccountLink, CardLink } from '../matchAccount';
import { findCoalescePartner, merchantsSimilar, COALESCE_WINDOW_MS } from '../coalesce';
import { findSavedDuplicate } from '../matchSaved';
import { suggestCategory, resolveReview } from '../suggest';
import { CategoryRule } from '../../../types';
import { CoupleSplitRule } from '../../splitRules';

const T0 = new Date(2026, 11, 14, 12, 0).getTime();

describe('vínculo por instituição + modalidade', () => {
  const accounts: AccountLink[] = [
    { id: 'acc-nu', institution: 'nubank', modality: 'conta', isActive: true },
    { id: 'acc-itau', institution: 'itau', modality: null, isActive: true },
    { id: 'acc-swile-voucher', institution: 'swile', modality: 'voucher', isActive: true },
    { id: 'acc-swile-total', institution: 'swile', modality: 'total', isActive: true },
    { id: 'acc-bb-velha', institution: 'bb', modality: 'conta', isActive: false },
  ];
  const cards: CardLink[] = [
    { id: 'card-nu', institution: 'nubank', lastDigits: '1234', isActive: true },
    { id: 'card-itau-a', institution: 'itau', lastDigits: '4321', isActive: true },
    { id: 'card-itau-b', institution: 'itau', lastDigits: '8765', isActive: true },
    { id: 'card-sem-inst', institution: null, lastDigits: '5555', isActive: true },
  ];

  it('crédito vai para o cartão da instituição', () => {
    expect(matchAccount({ institution: 'nubank', modality: 'credito' }, accounts, cards)).toEqual({
      accountId: null,
      creditCardId: 'card-nu',
    });
  });

  it('dois cartões da mesma instituição: os 4 dígitos desempatam; sem dígitos, não chuta', () => {
    expect(matchAccount({ institution: 'itau', modality: 'credito', lastDigits: '8765' }, accounts, cards).creditCardId).toBe('card-itau-b');
    expect(matchAccount({ institution: 'itau', modality: 'credito' }, accounts, cards).creditCardId).toBeNull();
  });

  it('dígitos sozinhos não vinculam cartão de outra instituição', () => {
    expect(matchAccount({ institution: 'nubank', modality: 'credito', lastDigits: '4321' }, accounts, cards).creditCardId).toBe('card-nu');
  });

  it('débito, Pix e conta vão para a conta da instituição (modalidade conta ou vazia)', () => {
    expect(matchAccount({ institution: 'nubank', modality: 'debito' }, accounts, cards).accountId).toBe('acc-nu');
    expect(matchAccount({ institution: 'nubank', modality: 'conta' }, accounts, cards).accountId).toBe('acc-nu');
    expect(matchAccount({ institution: 'itau', modality: 'conta' }, accounts, cards).accountId).toBe('acc-itau');
  });

  it('Swile: voucher e total são contas diferentes', () => {
    expect(matchAccount({ institution: 'swile', modality: 'voucher' }, accounts, cards).accountId).toBe('acc-swile-voucher');
    expect(matchAccount({ institution: 'swile', modality: 'total' }, accounts, cards).accountId).toBe('acc-swile-total');
  });

  it('conta inativa ou instituição sem conta → sem vínculo', () => {
    expect(matchAccount({ institution: 'bb', modality: 'conta' }, accounts, cards)).toEqual({ accountId: null, creditCardId: null });
    expect(matchAccount({ institution: 'btg', modality: 'debito' }, accounts, cards)).toEqual({ accountId: null, creditCardId: null });
  });

  it('carteira sem fusão: só os 4 dígitos indicam o cartão', () => {
    expect(matchAccount({ institution: 'samsung_wallet', modality: null, lastDigits: '5555' }, accounts, cards).creditCardId).toBe('card-sem-inst');
    expect(matchAccount({ institution: 'google_wallet', modality: null }, accounts, cards)).toEqual({ accountId: null, creditCardId: null });
  });
});

describe('fusão Wallet ↔ emissor', () => {
  const wallet = {
    id: 'w1',
    institution: 'samsung_wallet' as const,
    amountCents: 3250,
    occurredAt: T0,
    merchantNorm: 'restaurante sabor',
  };
  const issuer = {
    id: 'i1',
    institution: 'swile' as const,
    amountCents: 3250,
    occurredAt: T0 + 90_000,
    merchantNorm: 'restaurante sabor ltda',
  };

  it('mesmo valor em centavos, até 3 min e estabelecimento parecido → funde', () => {
    expect(findCoalescePartner(issuer, [wallet])?.id).toBe('w1');
    expect(findCoalescePartner(wallet, [issuer])?.id).toBe('i1');
  });

  it('a janela é de 3 minutos, nos dois sentidos', () => {
    expect(COALESCE_WINDOW_MS).toBe(180_000);
    expect(findCoalescePartner({ ...issuer, occurredAt: T0 - 180_000 }, [wallet])?.id).toBe('w1');
    expect(findCoalescePartner({ ...issuer, occurredAt: T0 + 180_001 }, [wallet])).toBeNull();
  });

  it('um centavo de diferença não funde', () => {
    expect(findCoalescePartner({ ...issuer, amountCents: 3251 }, [wallet])).toBeNull();
  });

  it('estabelecimentos diferentes não fundem; estabelecimento ausente de um lado funde', () => {
    expect(findCoalescePartner({ ...issuer, merchantNorm: 'posto ipiranga' }, [wallet])).toBeNull();
    expect(findCoalescePartner({ ...issuer, merchantNorm: '' }, [wallet])?.id).toBe('w1');
  });

  it('emissor com emissor (ou carteira com carteira) nunca funde: são duas compras', () => {
    expect(findCoalescePartner(issuer, [{ ...issuer, id: 'i2', institution: 'nubank' }])).toBeNull();
    expect(findCoalescePartner(wallet, [{ ...wallet, id: 'w2', institution: 'google_wallet' }])).toBeNull();
  });

  it('com vários candidatos, escolhe o mais próximo no tempo', () => {
    const far = { ...wallet, id: 'w-longe', occurredAt: T0 + 170_000 };
    const near = { ...wallet, id: 'w-perto', occurredAt: T0 + 80_000 };
    expect(findCoalescePartner(issuer, [far, near])?.id).toBe('w-perto');
  });

  it('semelhança de estabelecimento', () => {
    expect(merchantsSimilar('restaurante sabor', 'restaurante sabor ltda')).toBe(true);
    expect(merchantsSimilar('ifood *restaurante', 'ifood')).toBe(true);
    expect(merchantsSimilar('padaria pao quente', 'pao quente padaria')).toBe(true);
    expect(merchantsSimilar('padaria pao quente', 'farmacia popular')).toBe(false);
  });
});

describe('possível duplicado contra lançamentos salvos', () => {
  const txs = [
    { id: 'tx-cafe', amount: 32.5, date: '2026-12-14T11:58', classification: 'despesa_variavel' },
    { id: 'tx-salario', amount: 1200, date: '2026-12-13', classification: 'receita' },
  ];

  it('mesmo valor em centavos e data próxima → marca o lançamento', () => {
    expect(findSavedDuplicate({ amountCents: 3250, occurredAt: T0, intent: 'compra' }, txs)).toBe('tx-cafe');
    expect(findSavedDuplicate({ amountCents: 120000, occurredAt: T0, intent: 'entrada' }, txs)).toBe('tx-salario');
  });

  it('valor diferente, sentido diferente ou data longe → nada', () => {
    expect(findSavedDuplicate({ amountCents: 3251, occurredAt: T0, intent: 'compra' }, txs)).toBeNull();
    expect(findSavedDuplicate({ amountCents: 3250, occurredAt: T0, intent: 'entrada' }, txs)).toBeNull();
    const twoDaysLater = new Date(2026, 11, 16, 12, 0).getTime();
    expect(findSavedDuplicate({ amountCents: 3250, occurredAt: twoDaysLater, intent: 'compra' }, txs)).toBeNull();
  });

  it('valor em reais com resíduo de ponto flutuante ainda bate nos centavos', () => {
    expect(
      findSavedDuplicate({ amountCents: 30, occurredAt: T0, intent: 'compra' }, [
        { id: 'tx-float', amount: 0.1 + 0.2, date: '2026-12-14', classification: 'despesa_variavel' },
      ])
    ).toBe('tx-float');
  });
});

describe('sugestão de categoria', () => {
  const classes = new Map<string, string>([
    ['cat-alimentacao', 'despesa_variavel'],
    ['cat-mercado', 'despesa_variavel'],
    ['cat-salario', 'receita'],
  ]);
  const rules: CategoryRule[] = [
    {
      id: 'r1',
      pattern: 'restaurante',
      categoryId: 'cat-alimentacao',
      categoryName: 'Alimentação',
      subcategory: 'Restaurante',
      matchCount: 3,
      lastUsedAt: 1,
    },
  ];

  it('histórico do mesmo estabelecimento vence a regra', () => {
    const history = [{ merchantNorm: 'restaurante sabor', categoryId: 'cat-mercado', subcategory: null, count: 2 }];
    expect(suggestCategory({ merchantNorm: 'restaurante sabor', intent: 'compra' }, rules, history, classes)).toEqual({
      categoryId: 'cat-mercado',
      subcategory: null,
    });
  });

  it('sem histórico, usa a regra aprendida (category_rules)', () => {
    expect(suggestCategory({ merchantNorm: 'restaurante novo', intent: 'compra' }, rules, [], classes)).toEqual({
      categoryId: 'cat-alimentacao',
      subcategory: 'Restaurante',
    });
  });

  it('não sugere categoria de despesa para uma entrada (nem o contrário)', () => {
    expect(suggestCategory({ merchantNorm: 'restaurante sabor', intent: 'entrada' }, rules, [], classes)).toBeNull();
    const history = [{ merchantNorm: 'empresa exemplo', categoryId: 'cat-salario', subcategory: null, count: 5 }];
    expect(suggestCategory({ merchantNorm: 'empresa exemplo', intent: 'entrada' }, rules, history, classes)?.categoryId).toBe('cat-salario');
    expect(suggestCategory({ merchantNorm: 'empresa exemplo', intent: 'compra' }, rules, history, classes)).toBeNull();
  });

  it('categoria que não existe mais (inativa) é ignorada', () => {
    const history = [{ merchantNorm: 'loja', categoryId: 'cat-apagada', subcategory: null, count: 9 }];
    expect(suggestCategory({ merchantNorm: 'loja', intent: 'compra' }, [], history, classes)).toBeNull();
  });
});

describe('revisão obrigatória', () => {
  const splitRules: CoupleSplitRule[] = [
    { id: 'sr1', categoryId: 'cat-mercado', subcategory: '', mode: 'proportional', myPct: null },
  ];

  it('casal pareado + regra de divisão → compartilhado e sempre revisado', () => {
    expect(resolveReview({ intent: 'compra', categoryId: 'cat-mercado', subcategory: null, coupleLinked: true, splitRules })).toEqual({
      isShared: true,
      requiresReview: true,
    });
  });

  it('sem pareamento, a regra de divisão não vale', () => {
    expect(resolveReview({ intent: 'compra', categoryId: 'cat-mercado', subcategory: null, coupleLinked: false, splitRules })).toEqual({
      isShared: false,
      requiresReview: false,
    });
  });

  it('transferência própria e pagamento de fatura sempre passam pela revisão', () => {
    for (const intent of ['transferencia_propria', 'pagamento_fatura'] as const) {
      expect(resolveReview({ intent, categoryId: null, subcategory: null, coupleLinked: false, splitRules: [] }).requiresReview).toBe(true);
    }
  });

  it('entrada nunca é compartilhada', () => {
    expect(resolveReview({ intent: 'entrada', categoryId: 'cat-mercado', subcategory: null, coupleLinked: true, splitRules })).toEqual({
      isShared: false,
      requiresReview: false,
    });
  });
});
