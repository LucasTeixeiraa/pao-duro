import { findMatches, MatchCandidate, MatchTarget } from '../findMatches';

const tx = (over: Partial<MatchTarget> = {}): MatchTarget => ({
  id: 't1',
  amountCents: 4590,
  date: '2026-12-10',
  direction: 'saida',
  text: 'Padaria Pão Quente',
  accountId: 'acc-1',
  externalId: null,
  ...over,
});

const cand = (over: Partial<MatchCandidate> = {}): MatchCandidate => ({
  amountCents: 4590,
  date: '2026-12-10',
  direction: 'saida',
  text: 'PADARIA PAO QUENTE LTDA',
  accountId: 'acc-1',
  ...over,
});

describe('findMatches: motor único de casamento', () => {
  it('casa valor, sentido, data e texto iguais', () => {
    expect(findMatches(cand(), [tx()]).map((m) => m.id)).toEqual(['t1']);
  });

  it('external_id igual casa mesmo com valor e data diferentes', () => {
    const r = findMatches(cand({ externalId: 'fit-9', amountCents: 1 }), [tx({ externalId: 'fit-9' })]);
    expect(r).toEqual([expect.objectContaining({ id: 't1', reason: 'external_id' })]);
  });

  it('external_id diferente nos dois lados nunca casa', () => {
    expect(findMatches(cand({ externalId: 'a' }), [tx({ externalId: 'b' })])).toEqual([]);
  });

  it('um centavo de diferença não casa', () => {
    expect(findMatches(cand({ amountCents: 4591 }), [tx()])).toEqual([]);
  });

  it('sentido oposto não casa', () => {
    expect(findMatches(cand({ direction: 'entrada' }), [tx()])).toEqual([]);
  });

  it('janela padrão de 3 dias, configurável', () => {
    expect(findMatches(cand({ date: '2026-12-13' }), [tx()])).toHaveLength(1);
    expect(findMatches(cand({ date: '2026-12-14' }), [tx()])).toEqual([]);
    expect(findMatches(cand({ date: '2026-12-12' }), [tx()], { windowDays: 1 })).toEqual([]);
  });

  it('com hora dos dois lados, a janela é de 3 minutos', () => {
    const t = tx({ date: '2026-12-10T10:00' });
    expect(findMatches(cand({ date: '2026-12-10T10:03' }), [t])).toHaveLength(1);
    expect(findMatches(cand({ date: '2026-12-10T10:04' }), [t])).toEqual([]);
  });

  it('contas diferentes não casam; conta ausente de um lado é compatível', () => {
    expect(findMatches(cand({ accountId: 'acc-2' }), [tx()])).toEqual([]);
    expect(findMatches(cand({ accountId: null }), [tx()])).toHaveLength(1);
  });

  it('textos sem relação não casam quando os dois existem', () => {
    expect(findMatches(cand({ text: 'Posto Shell' }), [tx()])).toEqual([]);
    expect(findMatches(cand({ text: '' }), [tx()])).toHaveLength(1);
  });

  it('ordena pelo mais provável: texto parecido e data mais próxima primeiro', () => {
    const r = findMatches(cand({ text: '' }), [
      tx({ id: 'longe', date: '2026-12-12' }),
      tx({ id: 'perto', date: '2026-12-10' }),
    ]);
    expect(r.map((m) => m.id)).toEqual(['perto', 'longe']);
  });

  it('ignoreText desliga a checagem de texto', () => {
    expect(findMatches(cand({ text: 'Posto Shell' }), [tx()], { ignoreText: true })).toHaveLength(1);
  });
});
