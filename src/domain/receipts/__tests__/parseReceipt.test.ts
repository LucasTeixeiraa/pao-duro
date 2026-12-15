/** Comprovante (texto do OCR ou compartilhado) → rascunho de lançamento. Amostras inventadas. */
import { parseReceipt } from '../parseReceipt';

const PIX_ENVIADO = `Comprovante de transferência
Pix enviado
Valor
R$ 1.234,56
Data e hora
14/12/2026 - 11:58
Destino
Nome
Maria Exemplo da Silva
Instituição
Banco Fictício S.A.`;

const PIX_RECEBIDO = `Você recebeu um Pix
R$ 250,00
De
João Inventado
Data 03/11/26 às 08:15`;

const CUPOM = `PADARIA PAO DOURADO LTDA
CNPJ 00.000.000/0001-00
Pão francês 1kg     12,90
Café 500g           24,50
TOTAL R$ 37,40
05/12/2026 19:42:10`;

const PAGAMENTO_TEXTO = 'Você pagou R$ 89,90 para Farmácia Saúde em 7 dez 2026';

describe('parseReceipt', () => {
  it('Pix enviado: valor rotulado, data, hora e destinatário', () => {
    expect(parseReceipt(PIX_ENVIADO)).toEqual({
      amountCents: 123456,
      direction: 'saida',
      date: '2026-12-14',
      time: '11:58',
      counterpart: 'Maria Exemplo da Silva',
    });
  });

  it('Pix recebido vira entrada, com ano de 2 dígitos e o pagador', () => {
    expect(parseReceipt(PIX_RECEBIDO)).toEqual({
      amountCents: 25000,
      direction: 'entrada',
      date: '2026-11-03',
      time: '08:15',
      counterpart: 'João Inventado',
    });
  });

  it('cupom: usa o TOTAL, não os itens, e o nome da loja na primeira linha', () => {
    expect(parseReceipt(CUPOM)).toEqual({
      amountCents: 3740,
      direction: 'saida',
      date: '2026-12-05',
      time: '19:42',
      counterpart: 'Padaria Pao Dourado',
    });
  });

  it('texto corrido com data por extenso', () => {
    expect(parseReceipt(PAGAMENTO_TEXTO)).toEqual({
      amountCents: 8990,
      direction: 'saida',
      date: '2026-12-07',
      time: null,
      counterpart: 'Farmácia Saúde',
    });
  });

  it('sem valor reconhecível devolve null (nunca inventa)', () => {
    expect(parseReceipt('foto borrada sem números')).toBeNull();
    expect(parseReceipt('Valor R$ 0,00')).toBeNull();
  });

  it('OCR com R$ grudado e espaços estranhos', () => {
    expect(parseReceipt('Valor  R$45,9\n01/02/2026')?.amountCents).toBe(4590);
  });
});
