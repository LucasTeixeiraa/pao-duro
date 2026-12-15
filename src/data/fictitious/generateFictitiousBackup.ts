/**
 * Gera um backup com dados 100% inventados (nomes, valores, datas), no formato
 * de `backupRestore`, para testar no emulador sem tocar em dados reais.
 *
 * Determinístico: a mesma semente e a mesma data de referência geram o mesmo arquivo.
 * Sem imports de runtime: roda tanto no Jest quanto direto no Node (type stripping),
 * via `scripts/gerar-dados-ficticios.mjs`.
 *
 * Cenário de teste fixo no mês de referência: a categoria Compras & Lazer tem teto
 * de R$ 500,00 e exatamente R$ 350,00 gastos (70%). Lançar R$ 80,00 passa de 80%;
 * lançar mais R$ 80,00 passa de 100%.
 */
import type { BackupPayloadData } from '../../db/backupRestore';

export interface FictitiousOptions {
  /** Data de referência "YYYY-MM-DD" (o "hoje" dos dados) */
  until: string;
  seed?: number;
  /** Meses de histórico, contando o de referência */
  months?: number;
}

interface CategoryLike {
  id: string;
  name: string;
  classification: string;
  icon: string;
  color: string;
  subcategories: string[];
  order: number;
  budgetLimit?: number;
}

export const LAZER_BUDGET_CENTS = 50000;
export const LAZER_SPENT_CENTS = 35000;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

const VARIAVEIS: { cat: string; sub: string; titles: string[]; min: number; max: number; weight: number }[] = [
  { cat: 'cat-alimentacao', sub: 'Supermercado', titles: ['Mercado Bom Preço', 'Supermercado Central', 'Atacadão da Esquina'], min: 4000, max: 32000, weight: 6 },
  { cat: 'cat-alimentacao', sub: 'Padaria & Café', titles: ['Padaria Pão Quente', 'Café do Largo'], min: 600, max: 3500, weight: 10 },
  { cat: 'cat-alimentacao', sub: 'Restaurante', titles: ['Restaurante Sabor Caseiro', 'Cantina da Praça'], min: 2500, max: 9000, weight: 4 },
  { cat: 'cat-alimentacao', sub: 'Delivery', titles: ['Delivery Pizza Feliz', 'Delivery Sushi Leve'], min: 3000, max: 8500, weight: 3 },
  { cat: 'cat-transporte', sub: 'Apps (Uber/99)', titles: ['Corrida App'], min: 900, max: 4500, weight: 6 },
  { cat: 'cat-transporte', sub: 'Combustível', titles: ['Posto Avenida'], min: 8000, max: 22000, weight: 2 },
  { cat: 'cat-cuidados', sub: 'Barbearia / Salão', titles: ['Barbearia Navalha'], min: 4000, max: 7000, weight: 1 },
  { cat: 'cat-saude', sub: 'Farmácia', titles: ['Farmácia Vida'], min: 1200, max: 9000, weight: 2 },
  { cat: 'cat-diversos', sub: '', titles: ['Loja de Utilidades', 'Papelaria Central'], min: 800, max: 6000, weight: 2 },
];

const LAZER_TITLES = ['Cinema Shopping', 'Livraria Página', 'Loja de Games'];

const FIXAS = [
  { id: 'fe-fict-aluguel', title: 'Aluguel', cat: 'cat-moradia', amount: 180000, day: 5 },
  { id: 'fe-fict-internet', title: 'Internet Fibra', cat: 'cat-contas', amount: 11000, day: 15 },
  { id: 'fe-fict-luz', title: 'Conta de Luz', cat: 'cat-contas', amount: 16000, day: 12 },
  { id: 'fe-fict-streaming', title: 'Streaming de Vídeo', cat: 'cat-assinaturas', amount: 4490, day: 20 },
  { id: 'fe-fict-academia', title: 'Academia Corpo Leve', cat: 'cat-bem-estar', amount: 12000, day: 8 },
];

export function generateFictitiousBackup(
  baseCategories: CategoryLike[],
  { until, seed = 42, months = 12 }: FictitiousOptions
): BackupPayloadData {
  const rand = mulberry32(seed);
  const between = (min: number, max: number) => Math.round(min + rand() * (max - min));
  const [uy, um, ud] = until.split('-').map(Number);
  const createdAt = Date.UTC(uy, um - 1 - months, 1);

  const categories = baseCategories.map((c) => ({
    ...c,
    budgetLimit:
      c.id === 'cat-compras-lazer'
        ? LAZER_BUDGET_CENTS / 100
        : c.id === 'cat-alimentacao'
          ? 2200
          : c.id === 'cat-transporte'
            ? 700
            : undefined,
  }));
  const byId = new Map<string, CategoryLike>(categories.map((c) => [c.id, c]));
  // Categoria técnica (criada pelo seedEssentials ao restaurar): só para preencher os campos do lançamento
  byId.set('cat-transferencia', {
    id: 'cat-transferencia',
    name: 'Transferência Interna',
    classification: 'despesa_variavel',
    icon: 'swap-horiz',
    color: '#06B6D4',
    subcategories: [],
    order: 999,
  });

  const accounts = [
    { id: 'acc-fict-corrente', name: 'Conta Corrente', type: 'checking', color: '#8B5CF6', icon: 'business-outline', order: 0 },
    { id: 'acc-fict-reserva', name: 'Reserva', type: 'investment', color: '#10B981', icon: 'trending-up-outline', order: 1 },
    { id: 'acc-fict-vale', name: 'Vale', type: 'voucher', color: '#F59E0B', icon: 'restaurant-outline', order: 2 },
    { id: 'acc-fict-dinheiro', name: 'Dinheiro', type: 'cash', color: '#64748B', icon: 'cash-outline', order: 3 },
  ];
  const balances = new Map<string, number>([
    ['acc-fict-corrente', 350000],
    ['acc-fict-reserva', 800000],
    ['acc-fict-vale', 0],
    ['acc-fict-dinheiro', 20000],
  ]);

  type Tx = BackupPayloadData['transactions'][number];
  const transactions: Tx[] = [];
  let seq = 0;
  const push = (
    date: string,
    title: string,
    cents: number,
    classification: Tx['classification'],
    catId: string,
    extra: Partial<Tx> = {}
  ) => {
    const cat = byId.get(catId)!;
    seq += 1;
    transactions.push({
      id: `tx-fict-${String(seq).padStart(5, '0')}`,
      title,
      amount: cents / 100,
      date,
      classification,
      categoryId: cat.id,
      categoryName: cat.name,
      categoryIcon: cat.icon,
      categoryColor: cat.color,
      createdAt: createdAt + seq,
      ...extra,
    } as Tx);
    const acc = extra.accountId;
    if (acc && !extra.creditCardId) {
      const sign = classification === 'receita' ? 1 : -1;
      balances.set(acc, (balances.get(acc) ?? 0) + sign * cents);
    }
  };

  for (let m = months - 1; m >= 0; m--) {
    const d = new Date(uy, um - 1 - m, 1);
    const y = d.getFullYear();
    const mo = d.getMonth() + 1;
    const ym = `${y}-${pad(mo)}`;
    const isRef = m === 0;
    const lastDay = isRef ? ud : new Date(y, mo, 0).getDate();
    const at = (day: number, hh = between(8, 21), mm = between(0, 59)) => `${ym}-${pad(day)}T${pad(hh)}:${pad(mm)}`;

    if (lastDay >= 5) push(at(5, 9, 0), 'Salário Empresa Fictícia', 720000, 'receita', 'cat-salario', { accountId: 'acc-fict-corrente', paymentMethodName: 'PIX' });
    push(at(1, 8, 0), 'Crédito do Vale', 90000, 'receita', 'cat-outras-entradas', { accountId: 'acc-fict-vale' });

    for (const fe of FIXAS) {
      if (fe.day > lastDay) continue;
      const cat = byId.get(fe.cat)!;
      push(at(fe.day), fe.title, fe.amount, cat.classification as Tx['classification'], fe.cat, {
        accountId: 'acc-fict-corrente',
        isFixed: true,
        fixedExpenseId: fe.id,
        paymentMethodName: 'PIX',
      });
    }

    // Guardar na reserva
    if (lastDay >= 6) {
      push(at(6), 'Guardar na reserva', 50000, 'transferencia_interna', 'cat-transferencia', {
        accountId: 'acc-fict-corrente',
        destinationAccountId: 'acc-fict-reserva',
        transferType: 'bank_to_bank',
      });
      balances.set('acc-fict-reserva', (balances.get('acc-fict-reserva') ?? 0) + 50000);
    }

    // Variáveis: ~230 por mês cheio
    const totalWeight = VARIAVEIS.reduce((s, v) => s + v.weight, 0);
    const count = Math.round((230 * lastDay) / 30);
    for (let i = 0; i < count; i++) {
      let r = rand() * totalWeight;
      const pick = VARIAVEIS.find((v) => (r -= v.weight) < 0) ?? VARIAVEIS[0];
      const day = between(1, lastDay);
      const cents = Math.round(between(pick.min, pick.max) / 10) * 10;
      const useVale = pick.cat === 'cat-alimentacao' && rand() < 0.25;
      const cat = byId.get(pick.cat)!;
      push(at(day), pick.titles[between(0, pick.titles.length - 1)], Math.max(100, Math.round(cents / 4)), cat.classification as Tx['classification'], pick.cat, {
        subcategory: pick.sub || undefined,
        accountId: useVale ? 'acc-fict-vale' : 'acc-fict-corrente',
        paymentMethodName: useVale ? 'Vale' : 'PIX',
      });
    }

    // Lazer: no mês de referência fecha em exatamente R$ 350,00 (cenário do alerta de teto)
    const lazerTotal = isRef ? LAZER_SPENT_CENTS : between(20000, 48000);
    const parts = [Math.round(lazerTotal * 0.5), Math.round(lazerTotal * 0.3)];
    parts.push(lazerTotal - parts[0] - parts[1]);
    parts.forEach((cents, i) =>
      push(at(Math.min(lastDay, 2 + i * 4)), LAZER_TITLES[i], cents, 'despesa_variavel', 'cat-compras-lazer', {
        subcategory: 'Cinema, Shows & Eventos',
        accountId: 'acc-fict-corrente',
        paymentMethodName: 'PIX',
      })
    );
  }

  const fixedExpenses = FIXAS.map((fe) => {
    const cat = byId.get(fe.cat)!;
    return {
      id: fe.id,
      title: fe.title,
      amount: fe.amount / 100,
      categoryId: cat.id,
      categoryName: cat.name,
      categoryIcon: cat.icon,
      categoryColor: cat.color,
      paymentMethodName: 'PIX',
      recurrence: 'mensal',
      dueDay: fe.day,
      durationMode: 'indeterminada',
      startDate: `${uy - 1}-${pad(um)}`,
      active: true,
      createdAt,
    };
  });

  return {
    version: 4,
    exportedAt: `${until}T12:00:00.000Z`,
    categories: categories as BackupPayloadData['categories'],
    transactions,
    fixedExpenses: fixedExpenses as BackupPayloadData['fixedExpenses'],
    accounts: accounts.map((a) => ({
      ...a,
      balance: (balances.get(a.id) ?? 0) / 100,
      isFavorite: a.order === 0,
      isActive: true,
      createdAt,
    })) as BackupPayloadData['accounts'],
    savingsGoals: [
      {
        id: 'goal-fict-viagem',
        name: 'Viagem de férias',
        targetAmount: 6000,
        currentAmount: 1850,
        color: '#06B6D4',
        icon: 'airplane-outline',
        isCompleted: false,
        createdAt,
      },
    ] as BackupPayloadData['savingsGoals'],
  };
}
