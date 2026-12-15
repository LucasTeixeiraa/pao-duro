/**
 * Parsers de notificação por emissor + filtro de ruído + 5 intenções.
 *
 * Os textos seguem formatos conhecidos de cada banco, mas ainda não foram
 * conferidos num aparelho real: a confirmar com o Gravador de Diagnóstico (PR #5B).
 * Quando um formato real divergir, acrescente o texto real aqui antes de corrigir.
 */
import { parseAmountToCents } from '../amount';
import { detectNoise } from '../noiseFilter';
import { parseNotification } from '../parseNotification';
import { allowedPackages, resolveInstitution, SHELL_TEST_PACKAGE } from '../institutions';
import { RawNotification } from '../types';

const AT = new Date(2026, 11, 14, 12, 30).getTime();
const raw = (packageName: string, title: string, text: string, postedAt = AT): RawNotification => ({
  packageName,
  title,
  text,
  postedAt,
});

const parsed = (n: RawNotification, testMode = false) => {
  const result = parseNotification(n, { testMode });
  if (!result.ok) throw new Error(`descartada: ${result.reason}`);
  return result.item;
};

describe('valor em centavos', () => {
  it.each([
    ['R$ 52,90', 5290],
    ['R$52,90', 5290],
    ['R$ 1.234,56', 123456],
    ['R$ 12.345.678,09', 1234567809],
    ['R$ 7', 700],
    ['R$ 0,99', 99],
    ['valor de R$ 89,90 em', 8990],
    ['R$ 10,5', 1050],
  ])('%s → %i', (text, cents) => {
    expect(parseAmountToCents(text)).toBe(cents);
  });

  it('sem valor em reais → null', () => {
    expect(parseAmountToCents('Seu código é 123456')).toBeNull();
    expect(parseAmountToCents('R$ ,00')).toBeNull();
  });

  it('nunca passa por ponto flutuante (0,29 continua 29 centavos)', () => {
    expect(parseAmountToCents('R$ 0,29')).toBe(29);
    expect(parseAmountToCents('R$ 1.000,10')).toBe(100010);
  });
});

describe('filtro de ruído', () => {
  it.each([
    ['Código de verificação', 'Seu código de verificação é 123456. Não compartilhe.'],
    ['Nubank', 'Use o código 482913 para entrar no app'],
    ['Token', 'Seu token de acesso é 991122'],
    ['Oferta especial', 'Aproveite! Cashback de R$ 10,00 na sua próxima compra'],
    ['Promoção', 'Você tem um empréstimo pré-aprovado de R$ 5.000,00'],
    ['Sua fatura fechou', 'Sua fatura de dezembro fechou em R$ 1.234,56'],
    ['Fatura', 'Sua fatura vence amanhã: R$ 980,00'],
    ['Limite', 'Seu limite disponível é de R$ 2.000,00'],
    ['Compra negada', 'Compra de R$ 50,00 em LOJA X foi recusada'],
    ['Compra não aprovada', 'Sua compra de R$ 30,00 não foi aprovada por saldo insuficiente'],
  ])('descarta "%s"', (title, text) => {
    expect(detectNoise(title, text)).not.toBeNull();
  });

  it.each([
    ['Compra aprovada', 'Compra de R$ 52,90 APROVADA em PADARIA PAO QUENTE para o cartão com final 1234.'],
    ['Pix recebido', 'Você recebeu um Pix de R$ 600,00'],
    ['Pagamento recebido', 'Recebemos o pagamento de R$ 830,15 da sua fatura.'],
  ])('mantém "%s"', (title, text) => {
    expect(detectNoise(title, text)).toBeNull();
  });
});

describe('allowlist e instituição', () => {
  it('pacote de banco conhecido vira instituição; outro app é descartado', () => {
    expect(resolveInstitution('com.nu.production', 'x', false)?.institution).toBe('nubank');
    expect(resolveInstitution('com.whatsapp', 'x', false)).toBeNull();
    expect(parseNotification(raw('com.whatsapp', 'Oi', 'R$ 10,00'), { testMode: false })).toEqual({
      ok: false,
      reason: 'pacote_desconhecido',
    });
  });

  it('modo de teste: adb shell vale com prefixo [instituição] no título', () => {
    expect(allowedPackages(false)).not.toContain(SHELL_TEST_PACKAGE);
    expect(allowedPackages(true)).toContain(SHELL_TEST_PACKAGE);
    expect(resolveInstitution(SHELL_TEST_PACKAGE, '[nubank] Compra aprovada', false)).toBeNull();
    expect(resolveInstitution(SHELL_TEST_PACKAGE, '[nubank] Compra aprovada', true)).toEqual({
      institution: 'nubank',
      title: 'Compra aprovada',
    });
    expect(resolveInstitution(SHELL_TEST_PACKAGE, 'Compra aprovada', true)).toBeNull();
    expect(resolveInstitution(SHELL_TEST_PACKAGE, '[banco_x] Compra', true)).toBeNull();
  });

  it('ruído e notificação sem valor são descartados com o motivo', () => {
    expect(
      parseNotification(raw('com.nu.production', 'Código', 'Seu código de verificação é 123456'), { testMode: false })
    ).toEqual({ ok: false, reason: 'ruido' });
    expect(
      parseNotification(raw('com.nu.production', 'Novidade', 'Conheça a nova função do app'), { testMode: false })
    ).toEqual({ ok: false, reason: 'sem_valor' });
  });
});

describe('Nubank', () => {
  const NU = 'com.nu.production';

  it('compra no crédito com final do cartão', () => {
    const item = parsed(raw(NU, 'Compra aprovada', 'Compra de R$ 52,90 APROVADA em PADARIA PAO QUENTE para o cartão com final 1234.'));
    expect(item).toMatchObject({
      institution: 'nubank',
      intent: 'compra',
      modality: 'credito',
      amountCents: 5290,
      merchant: 'PADARIA PAO QUENTE',
      lastDigits: '1234',
      occurredAt: AT,
      sourcePackage: NU,
    });
  });

  it('compra no débito', () => {
    const item = parsed(raw(NU, 'Compra no débito aprovada', 'Compra no débito de R$ 23,50 APROVADA em MERCADO BOM PRECO.'));
    expect(item).toMatchObject({ intent: 'compra', modality: 'debito', amountCents: 2350, merchant: 'MERCADO BOM PRECO' });
  });

  it('Pix/transferência enviada', () => {
    const item = parsed(raw(NU, 'Transferência enviada', 'Você enviou uma transferência de R$ 150,00 para Maria Souza.'));
    expect(item).toMatchObject({ intent: 'saida_pix_ted', modality: 'conta', amountCents: 15000, merchant: 'Maria Souza' });
  });

  it('Pix recebido', () => {
    const item = parsed(raw(NU, 'Transferência recebida', 'Você recebeu uma transferência de R$ 1.200,00 de EMPRESA EXEMPLO LTDA.'));
    expect(item).toMatchObject({ intent: 'entrada', modality: 'conta', amountCents: 120000, merchant: 'EMPRESA EXEMPLO LTDA' });
  });

  it('pagamento da fatura', () => {
    const item = parsed(raw(NU, 'Pagamento recebido', 'Recebemos o pagamento de R$ 830,15 da sua fatura.'));
    expect(item).toMatchObject({ intent: 'pagamento_fatura', modality: 'credito', amountCents: 83015 });
  });

  it('guardar e resgatar da Caixinha são transferências próprias', () => {
    expect(parsed(raw(NU, 'Dinheiro guardado', 'Você guardou R$ 200,00 na sua Caixinha Viagem.'))).toMatchObject({
      intent: 'transferencia_propria',
      amountCents: 20000,
    });
    expect(parsed(raw(NU, 'Resgate feito', 'Você resgatou R$ 100,00 da sua Caixinha.'))).toMatchObject({
      intent: 'transferencia_propria',
      amountCents: 10000,
    });
  });
});

describe('Itaú', () => {
  const ITAU = 'com.itau';

  it('compra no cartão com final, data e hora no texto', () => {
    const item = parsed(raw(ITAU, 'Itaú', 'Compra aprovada no cartão final 4321 no valor de R$ 89,90 em DROGARIA SAUDE em 12/12 às 14:05.'));
    expect(item).toMatchObject({
      institution: 'itau',
      intent: 'compra',
      modality: 'credito',
      amountCents: 8990,
      merchant: 'DROGARIA SAUDE',
      lastDigits: '4321',
    });
  });

  it('compra no débito', () => {
    const item = parsed(raw(ITAU, 'Itaú', 'Compra no débito aprovada no cartão final 4321: R$ 15,00 em PADARIA CENTRAL.'));
    expect(item).toMatchObject({ intent: 'compra', modality: 'debito', amountCents: 1500, merchant: 'PADARIA CENTRAL' });
  });

  it('Pix enviado e recebido', () => {
    expect(parsed(raw(ITAU, 'Pix enviado', 'Pix enviado: R$ 45,00 para JOAO SILVA.'))).toMatchObject({
      intent: 'saida_pix_ted',
      modality: 'conta',
      amountCents: 4500,
      merchant: 'JOAO SILVA',
    });
    expect(parsed(raw(ITAU, 'Pix recebido', 'Pix recebido: R$ 300,00 de BRUNA LIMA.'))).toMatchObject({
      intent: 'entrada',
      amountCents: 30000,
      merchant: 'BRUNA LIMA',
    });
  });

  it('TED e boleto pagos contam como saída', () => {
    expect(parsed(raw(ITAU, 'TED enviada', 'TED de R$ 1.000,00 enviada para CARLOS PEREIRA.'))).toMatchObject({
      intent: 'saida_pix_ted',
      amountCents: 100000,
    });
    expect(parsed(raw(ITAU, 'Pagamento efetuado', 'Pagamento de boleto de R$ 210,40 efetuado para CONDOMINIO ED. SOL.'))).toMatchObject({
      intent: 'saida_pix_ted',
      amountCents: 21040,
    });
  });
});

describe('Swile (2 saldos: voucher e total)', () => {
  const SW = 'com.swile.app';

  it('compra no saldo de Refeição ou Alimentação vai para o voucher', () => {
    expect(parsed(raw(SW, 'Pagamento aprovado', 'Você pagou R$ 32,50 em RESTAURANTE SABOR com seu saldo Refeição.'))).toMatchObject({
      institution: 'swile',
      intent: 'compra',
      modality: 'voucher',
      amountCents: 3250,
      merchant: 'RESTAURANTE SABOR',
    });
    expect(parsed(raw(SW, 'Pagamento aprovado', 'Você pagou R$ 210,00 em SUPERMERCADO ABC com seu saldo Alimentação.'))).toMatchObject({
      modality: 'voucher',
    });
  });

  it('compra no Swile Total', () => {
    expect(parsed(raw(SW, 'Pagamento aprovado', 'Você pagou R$ 59,90 em LIVRARIA LER com seu saldo Swile Total.'))).toMatchObject({
      intent: 'compra',
      modality: 'total',
      merchant: 'LIVRARIA LER',
    });
  });

  it('crédito do benefício é entrada no voucher', () => {
    expect(parsed(raw(SW, 'Saldo disponível', 'Você recebeu R$ 800,00 de crédito em Refeição.'))).toMatchObject({
      intent: 'entrada',
      modality: 'voucher',
      amountCents: 80000,
    });
  });
});

describe('Banco do Brasil, Caixa e BTG', () => {
  it('BB: compra no Ourocard e Pix', () => {
    expect(parsed(raw('br.com.bb.android', 'BB', 'Compra no Ourocard final 9876 aprovada: R$ 120,00 em SUPERMERCADO ABC.'))).toMatchObject({
      institution: 'bb',
      intent: 'compra',
      modality: 'credito',
      amountCents: 12000,
      merchant: 'SUPERMERCADO ABC',
      lastDigits: '9876',
    });
    expect(parsed(raw('br.com.bb.android', 'Pix', 'Pix enviado de R$ 60,00 para CARLOS.'))).toMatchObject({
      intent: 'saida_pix_ted',
      merchant: 'CARLOS',
    });
  });

  it('Caixa: compra no débito; Caixa Tem: Pix recebido sem remetente', () => {
    expect(parsed(raw('br.com.gabba.Caixa', 'CAIXA', 'Compra aprovada com cartão de débito final 1111: R$ 15,00 em PADARIA.'))).toMatchObject({
      institution: 'caixa',
      intent: 'compra',
      modality: 'debito',
      amountCents: 1500,
      merchant: 'PADARIA',
      lastDigits: '1111',
    });
    expect(parsed(raw('br.gov.caixa.tem', 'Caixa Tem', 'Você recebeu um Pix de R$ 600,00'))).toMatchObject({
      institution: 'caixa',
      intent: 'entrada',
      modality: 'conta',
      amountCents: 60000,
      merchant: '',
    });
  });

  it('BTG: compra no crédito', () => {
    expect(parsed(raw('com.btg.pactual.banking', 'BTG Pactual', 'Compra de R$ 250,00 aprovada no cartão final 2222 em LOJA Y.'))).toMatchObject({
      institution: 'btg',
      intent: 'compra',
      modality: 'credito',
      amountCents: 25000,
      merchant: 'LOJA Y',
      lastDigits: '2222',
    });
  });
});

describe('Carteiras (Tier 2)', () => {
  it('Samsung Wallet: compra sem modalidade (vem do emissor ao fundir)', () => {
    expect(parsed(raw('com.samsung.android.spay', 'Samsung Wallet', 'Pagamento de R$ 32,50 em RESTAURANTE SABOR com cartão •••• 5555'))).toMatchObject({
      institution: 'samsung_wallet',
      intent: 'compra',
      modality: null,
      amountCents: 3250,
      merchant: 'RESTAURANTE SABOR',
      lastDigits: '5555',
    });
  });

  it('Google Wallet: estabelecimento no título, valor e cartão no texto', () => {
    expect(parsed(raw('com.google.android.apps.walletnfcrel', 'RESTAURANTE SABOR', 'R$ 32,50 com Visa •••• 1234'))).toMatchObject({
      institution: 'google_wallet',
      intent: 'compra',
      modality: null,
      amountCents: 3250,
      merchant: 'RESTAURANTE SABOR',
      lastDigits: '1234',
    });
  });
});

describe('identidade da notificação (raw_hash)', () => {
  const NU = 'com.nu.production';
  const text = 'Compra de R$ 10,00 APROVADA em CAFE.';

  it('o mesmo post repetido tem o mesmo hash; outro horário é outra compra', () => {
    const a = parsed(raw(NU, 'Compra aprovada', text, AT));
    const b = parsed(raw(NU, 'Compra aprovada', text, AT));
    const c = parsed(raw(NU, 'Compra aprovada', text, AT + 60_000));
    expect(a.rawHash).toBe(b.rawHash);
    expect(a.rawHash).not.toBe(c.rawHash);
    expect(a.rawText).toBe(`Compra aprovada — ${text}`);
  });
});
