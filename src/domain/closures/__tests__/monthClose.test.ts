import { parseMonthCloseDay, resolveCloseDate, resolveMonthToOffer } from '../closeDate';
import {
  applyChecklistMark,
  computeMonthClosePreview,
  monthCloseChecklistKey,
  parseMonthCloseChecklist,
} from '../monthClose';

describe('resolveCloseDate', () => {
  it('dia fixo, limitado ao tamanho do mês', () => {
    expect(resolveCloseDate(10, '2026-11')).toBe('2026-11-10');
    expect(resolveCloseDate(31, '2026-11')).toBe('2026-11-30');
    expect(resolveCloseDate(31, '2026-02')).toBe('2026-02-28');
    expect(resolveCloseDate(30, '2028-02')).toBe('2028-02-29');
  });

  it('último dia útil pula sábado e domingo', () => {
    expect(resolveCloseDate('last_business_day', '2026-10')).toBe('2026-10-30'); // 31/10 é sábado
    expect(resolveCloseDate('last_business_day', '2026-05')).toBe('2026-05-29'); // 31/05 é domingo
    expect(resolveCloseDate('last_business_day', '2026-11')).toBe('2026-11-30'); // segunda
  });
});

describe('parseMonthCloseDay', () => {
  it('lê app_settings.month_close_day com padrão e limites', () => {
    expect(parseMonthCloseDay(null)).toBe('last_business_day');
    expect(parseMonthCloseDay('last_business_day')).toBe('last_business_day');
    expect(parseMonthCloseDay('15')).toBe(15);
    expect(parseMonthCloseDay('0')).toBe(1);
    expect(parseMonthCloseDay('45')).toBe(31);
    expect(parseMonthCloseDay('abc')).toBe('last_business_day');
  });
});

describe('resolveMonthToOffer', () => {
  it('antes da data de fechamento não oferece nada', () => {
    expect(resolveMonthToOffer({ setting: 25, today: '2026-11-20', closedMonths: ['2026-10'] })).toBeNull();
  });

  it('a partir da data de fechamento oferece o mês atual', () => {
    expect(resolveMonthToOffer({ setting: 25, today: '2026-11-25', closedMonths: ['2026-10'] })).toBe('2026-11');
    expect(resolveMonthToOffer({ setting: 25, today: '2026-11-25', closedMonths: ['2026-10', '2026-11'] })).toBeNull();
  });

  it('nos primeiros dias do mês seguinte oferece o anterior que ficou aberto', () => {
    expect(resolveMonthToOffer({ setting: 'last_business_day', today: '2026-12-03', closedMonths: [] })).toBe('2026-11');
    expect(resolveMonthToOffer({ setting: 'last_business_day', today: '2026-12-03', closedMonths: ['2026-11'] })).toBeNull();
    // passou da janela: só pelo acesso manual
    expect(resolveMonthToOffer({ setting: 'last_business_day', today: '2026-12-15', closedMonths: [] })).toBeNull();
  });

  it('virada de ano', () => {
    expect(resolveMonthToOffer({ setting: 31, today: '2027-01-02', closedMonths: [] })).toBe('2026-12');
  });

  it('mês anterior aberto tem prioridade sobre o atual', () => {
    expect(resolveMonthToOffer({ setting: 1, today: '2026-12-02', closedMonths: [] })).toBe('2026-11');
    expect(resolveMonthToOffer({ setting: 1, today: '2026-12-02', closedMonths: ['2026-11'] })).toBe('2026-12');
  });
});

describe('computeMonthClosePreview', () => {
  const transactions = [
    { classification: 'receita' as const, amount: 5000 },
    { classification: 'despesa_fixa' as const, amount: 1500.5 },
    { classification: 'despesa_variavel' as const, amount: 999.5 },
    { classification: 'transferencia_interna' as const, amount: 700 },
    { classification: 'ajuste_saldo' as const, amount: -50 },
    { classification: 'pagamento_fatura' as const, amount: 800 },
  ];
  const base = {
    monthKey: '2026-11',
    closeDate: '2026-11-30',
    transactions,
    pendingFixedCount: 2,
    invoicesToPayCount: 1,
    isCoupleActive: true,
    coupleOpenItems: 3,
    driveConnected: true,
    lastBackupDay: '2026-11-10',
    checklist: {},
  };

  it('resultado só com receitas e despesas (sem transferências, ajustes e faturas)', () => {
    expect(computeMonthClosePreview(base).summary).toEqual({
      monthKey: '2026-11', income: 5000, expense: 2500, result: 2500, savedPct: 50,
    });
  });

  it('checklist de 6 passos com o estado de cada um', () => {
    const p = computeMonthClosePreview(base);
    expect(p.steps.map((s) => [s.id, s.status])).toEqual([
      ['fixed_expenses', 'pending'],
      ['invoices', 'pending'],
      ['balances', 'pending'],
      ['surplus', 'pending'],
      ['couple', 'pending'],
      ['backup', 'pending'],
    ]);
    expect(p.allResolved).toBe(false);
  });

  it('passos somem quando não se aplicam e se resolvem pelos dados', () => {
    const p = computeMonthClosePreview({
      ...base,
      transactions: [{ classification: 'despesa_variavel', amount: 10 }],
      pendingFixedCount: 0,
      invoicesToPayCount: 0,
      isCoupleActive: false,
      driveConnected: false,
      checklist: { done: ['balances'] },
    });
    expect(Object.fromEntries(p.steps.map((s) => [s.id, s.status]))).toEqual({
      fixed_expenses: 'done',
      invoices: 'done',
      balances: 'done',
      surplus: 'not_applicable',
      couple: 'not_applicable',
      backup: 'not_applicable',
    });
    expect(p.summary.savedPct).toBe(0);
    expect(p.allResolved).toBe(true);
  });

  it('pular resolve o passo; backup depois da data de fechamento conta como feito', () => {
    const p = computeMonthClosePreview({
      ...base,
      coupleOpenItems: 0,
      lastBackupDay: '2026-11-30',
      checklist: { skipped: ['fixed_expenses', 'invoices', 'surplus'], done: ['balances'] },
    });
    expect(p.steps.map((s) => s.status)).toEqual(['skipped', 'skipped', 'done', 'skipped', 'done', 'done']);
    expect(p.allResolved).toBe(true);
  });
});

describe('checklist salvo do fechamento', () => {
  it('chave por mês e leitura tolerante', () => {
    expect(monthCloseChecklistKey('2026-11')).toBe('month_close_2026-11');
    expect(parseMonthCloseChecklist(null)).toEqual({});
    expect(parseMonthCloseChecklist('não é json')).toEqual({});
    expect(parseMonthCloseChecklist('{"done":["balances","xpto"],"skipped":"surplus"}')).toEqual({
      done: ['balances'],
      skipped: [],
    });
  });

  it('marcar troca o estado do passo e desmarcar volta a pendente', () => {
    let c = applyChecklistMark({}, 'balances', 'done');
    expect(c).toEqual({ done: ['balances'], skipped: [] });
    c = applyChecklistMark(c, 'balances', 'skipped');
    expect(c).toEqual({ done: [], skipped: ['balances'] });
    c = applyChecklistMark(c, 'balances', null);
    expect(c).toEqual({ done: [], skipped: [] });
  });
});
