/**
 * Gravador de Diagnóstico (PR #5B): o que fica registrado no aparelho para criar
 * casos de teste de bancos novos, sempre com os dados sensíveis mascarados.
 */
import {
  appendDiagnostics,
  diagnose,
  DIAGNOSTICS_MAX,
  DiagnosticEntry,
  maskSensitive,
  toTestCase,
} from '../diagnostics';
import { parseNotification } from '../parseNotification';
import { RawNotification } from '../types';

const NU = 'com.nu.production';
const raw = (title: string, text: string, packageName = NU, postedAt = 1_000): RawNotification => ({
  packageName,
  title,
  text,
  postedAt,
});

describe('maskSensitive', () => {
  it('troca cada dígito por 1, mantendo o formato do valor e do cartão', () => {
    expect(maskSensitive('Compra de R$ 52,90 APROVADA em PADARIA para o cartão com final 1234.')).toBe(
      'Compra de R$ 11,11 APROVADA em PADARIA para o cartão com final 1111.'
    );
  });

  it('esconde o nome de quem mandou ou recebeu o dinheiro, deixando a inicial', () => {
    expect(maskSensitive('Você recebeu uma transferência de R$ 1.200,00 de Maria da Silva Souza.')).toBe(
      'Você recebeu uma transferência de R$ 1.111,11 de M**** da S**** S****.'
    );
    expect(maskSensitive('Pix enviado para JOÃO PEREIRA com sucesso')).toBe('Pix enviado para J*** P****** com sucesso');
  });

  it('esconde e-mails (chave Pix)', () => {
    expect(maskSensitive('Pix para a chave fulano.tal@exemplo.com')).toBe('Pix para a chave ***@***');
  });

  it('mantém o estabelecimento (depois de "em"), que é o que o parser precisa', () => {
    expect(maskSensitive('Compra aprovada em MERCADO BOM PRECO')).toBe('Compra aprovada em MERCADO BOM PRECO');
  });
});

describe('diagnose', () => {
  it('registra o resultado do parser sem guardar o texto original', () => {
    const [entry] = diagnose([raw('Compra aprovada', 'Compra de R$ 52,90 APROVADA em PADARIA PAO QUENTE para o cartão com final 1234.')], false);
    expect(entry).toEqual({
      at: 1_000,
      packageName: NU,
      title: 'Compra aprovada',
      text: 'Compra de R$ 11,11 APROVADA em PADARIA PAO QUENTE para o cartão com final 1111.',
      outcome: 'fila',
      institution: 'nubank',
      intent: 'compra',
    });
    expect(JSON.stringify(entry)).not.toMatch(/52,90|1234/);
  });

  it('notificação descartada fica com o motivo', () => {
    const [noise, unknown] = diagnose(
      [raw('Seu código', 'Seu código de acesso é 123456'), raw('Oi', 'R$ 10,00', 'com.exemplo.qualquer')],
      false
    );
    expect(noise).toMatchObject({ outcome: 'ruido', text: 'Seu código de acesso é 111111' });
    expect(noise.intent).toBeUndefined();
    expect(unknown).toMatchObject({ outcome: 'pacote_desconhecido', packageName: 'com.exemplo.qualquer' });
  });
});

describe('appendDiagnostics', () => {
  const entry = (at: number): DiagnosticEntry => ({ at, packageName: NU, title: 't', text: 'x', outcome: 'ruido' });

  it('mais novo primeiro e no máximo DIAGNOSTICS_MAX registros', () => {
    const log = Array.from({ length: DIAGNOSTICS_MAX }, (_, i) => entry(DIAGNOSTICS_MAX - 1 - i)); // mais novo primeiro
    const next = appendDiagnostics(log, [entry(1000), entry(1001)]);
    expect(next).toHaveLength(DIAGNOSTICS_MAX);
    expect(next[0].at).toBe(1001);
    expect(next[1].at).toBe(1000);
    expect(next.some((e) => e.at === 0)).toBe(false);
  });
});

describe('toTestCase', () => {
  it('gera um caso de teste do Jest que roda o parser no texto mascarado', () => {
    const [entry] = diagnose([raw('Compra aprovada', 'Compra de R$ 52,90 APROVADA em PADARIA PAO QUENTE.')], false);
    const code = toTestCase(entry);
    expect(code).toContain("it('nubank: Compra aprovada'");
    expect(code).toContain('"Compra de R$ 11,11 APROVADA em PADARIA PAO QUENTE."');
    expect(code).toContain("intent: 'compra'");
    expect(code).toContain('amountCents: 1111');
    expect(code).not.toContain('52,90');
    // O valor esperado vem do próprio texto mascarado
    const parsed = parseNotification({ ...raw(entry.title, entry.text) }, { testMode: false });
    expect(parsed.ok && parsed.item.amountCents).toBe(1111);
  });

  it('notificação descartada vira um caso que espera o mesmo motivo', () => {
    const [entry] = diagnose([raw('Seu código', 'Seu código de acesso é 123456')], false);
    expect(toTestCase(entry)).toContain("reason: 'ruido'");
  });
});
