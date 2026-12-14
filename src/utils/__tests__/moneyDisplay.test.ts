import { formatMoneyDisplay } from '../moneyDisplay';
import { formatCurrency } from '../formatters';

// O Intl usa espaço não separável entre "R$" e o número; comparamos contra o próprio formatCurrency
const brl = (value: number) => formatCurrency(value);
const MASK = 'R$ ••••••';

describe('formatMoneyDisplay', () => {
  it('formata o valor em BRL sem sinal', () => {
    expect(formatMoneyDisplay({ value: 1234.5 })).toBe(brl(1234.5));
  });

  it('aplica prefixo e sufixo', () => {
    expect(formatMoneyDisplay({ value: 10, prefix: '+ ', suffix: '/dia' })).toBe(`+ ${brl(10)}/dia`);
  });

  it('com signed mostra + para positivo, − para negativo e nada para zero', () => {
    expect(formatMoneyDisplay({ value: 25.1, signed: true })).toBe(`+${brl(25.1)}`);
    expect(formatMoneyDisplay({ value: -25.1, signed: true })).toBe(`−${brl(25.1)}`);
    expect(formatMoneyDisplay({ value: 0, signed: true })).toBe(brl(0));
  });

  it('com signed decide o sinal em centavos inteiros (ruído de ponto flutuante não vira −R$ 0,00)', () => {
    expect(formatMoneyDisplay({ value: 0.1 + 0.2 - 0.3, signed: true })).toBe(brl(0));
    expect(formatMoneyDisplay({ value: -0.004, signed: true })).toBe(brl(0));
    expect(formatMoneyDisplay({ value: 0.1 + 0.2, signed: true })).toBe(`+${brl(0.3)}`);
  });

  it('no Modo Privacidade oculta valor, sinal e prefixo, mas mantém o sufixo', () => {
    expect(formatMoneyDisplay({ value: 99, privacy: true })).toBe(MASK);
    expect(formatMoneyDisplay({ value: -99, signed: true, privacy: true })).toBe(MASK);
    expect(formatMoneyDisplay({ value: 5, prefix: '+ ', suffix: '/mês', privacy: true })).toBe(`${MASK}/mês`);
  });

  it('trata NaN e Infinity como zero', () => {
    expect(formatMoneyDisplay({ value: Number.NaN })).toBe(brl(0));
    expect(formatMoneyDisplay({ value: Number.POSITIVE_INFINITY, signed: true })).toBe(brl(0));
  });
});
