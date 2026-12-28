import { SQLiteDatabase } from 'expo-sqlite';
import { eventForDate } from '../../domain/events/events';
import { EventRepository } from './EventRepository';
import { CategoryRule, TransactionClassification } from '../../types';
import { isCreditMethodName } from '../../utils/billing';
import { isExpenseClassification } from '../../utils/classification';
import { fromCents } from '../../utils/currencyMath';
import { getLocalDateISO } from '../../utils/formatters';
import { normalizeText } from '../../utils/text';
import { CoupleSplitRule } from '../../domain/splitRules';
import { COALESCE_WINDOW_MS, CoalesceCandidate, findCoalescePartner } from '../../domain/notifications/coalesce';
import { INSTITUTION_LABELS, WALLET_INSTITUTIONS } from '../../domain/notifications/institutions';
import { AccountLink, CardLink, matchAccount } from '../../domain/notifications/matchAccount';
import { findSavedDuplicate } from '../../domain/notifications/matchSaved';
import { parseNotification } from '../../domain/notifications/parseNotification';
import { PaymentMethodLink, suggestPaymentMethod } from '../../domain/notifications/suggestPaymentMethod';
import { MerchantHistory, resolveReview, suggestCategory } from '../../domain/notifications/suggest';
import {
  DiscardReason,
  InboxItem,
  InboxStatus,
  Institution,
  Modality,
  NotificationIntent,
  ParsedNotification,
  RawNotification,
} from '../../domain/notifications/types';
import { isCoupleLinked } from '../coupleLink';
import { HouseholdRepository } from './HouseholdRepository';
import { SplitRuleRepository } from './SplitRuleRepository';
import { TransactionRepository } from './TransactionRepository';

interface InboxRow {
  id: string;
  raw_hash: string;
  source_package: string;
  institution: string;
  modality: string | null;
  intent: string;
  amount_cents: number;
  merchant: string;
  merchant_norm: string;
  last_digits: string | null;
  occurred_at: number;
  raw_text: string;
  status: string;
  account_id: string | null;
  credit_card_id: string | null;
  payment_method_id: string | null;
  category_id: string | null;
  subcategory: string | null;
  is_shared: number;
  requires_review: number;
  duplicate_of_tx_id: string | null;
  merged_into_id: string | null;
  transaction_id: string | null;
  approval_batch_id: string | null;
  created_at: number;
  updated_at: number;
}

const mapRow = (r: InboxRow): InboxItem => ({
  id: r.id,
  rawHash: r.raw_hash,
  sourcePackage: r.source_package,
  institution: r.institution as Institution,
  modality: r.modality as Modality | null,
  intent: r.intent as NotificationIntent,
  amountCents: r.amount_cents,
  merchant: r.merchant,
  merchantNorm: r.merchant_norm,
  lastDigits: r.last_digits,
  occurredAt: r.occurred_at,
  rawText: r.raw_text,
  status: r.status as InboxStatus,
  accountId: r.account_id,
  creditCardId: r.credit_card_id,
  paymentMethodId: r.payment_method_id,
  categoryId: r.category_id,
  subcategory: r.subcategory,
  isShared: r.is_shared === 1,
  requiresReview: r.requires_review === 1,
  duplicateOfTxId: r.duplicate_of_tx_id,
  mergedIntoId: r.merged_into_id,
  transactionId: r.transaction_id,
  approvalBatchId: r.approval_batch_id,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export interface IngestSummary {
  /** Itens novos na fila (pendentes). */
  inserted: number;
  /** Notificações de carteira fundidas com a do emissor. */
  merged: number;
  /** Notificações que já estavam na fila (mesmo raw_hash). */
  repeated: number;
  discarded: Partial<Record<DiscardReason, number>>;
}

/** Só estas intenções viram lançamento direto; as outras exigem revisão (PR #5B). */
const APPROVABLE_INTENTS: ReadonlySet<NotificationIntent> = new Set(['compra', 'saida_pix_ted', 'entrada']);

const DAY_MS = 86_400_000;
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const pad = (n: number) => String(n).padStart(2, '0');
/** "YYYY-MM-DDTHH:mm" no fuso do aparelho. */
const localDateTime = (ms: number): string => {
  const d = new Date(ms);
  return `${getLocalDateISO(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(', ');

/** Contas e cartões como o vínculo os enxerga. */
async function loadLinks(db: SQLiteDatabase): Promise<{ accounts: AccountLink[]; cards: CardLink[] }> {
  const [accounts, cards] = await Promise.all([
    db.getAllAsync<{ id: string; institution: string | null; modality: string | null; is_active: number }>(
      'SELECT id, institution, modality, is_active FROM accounts'
    ),
    db.getAllAsync<{ id: string; institution: string | null; last_digits: string | null; is_active: number }>(
      'SELECT id, institution, last_digits, is_active FROM credit_cards'
    ),
  ]);
  return {
    accounts: accounts.map((a) => ({
      id: a.id,
      institution: a.institution as Institution | null,
      modality: a.modality as Modality | null,
      isActive: a.is_active === 1,
    })),
    cards: cards.map((c) => ({
      id: c.id,
      institution: c.institution as Institution | null,
      lastDigits: c.last_digits,
      isActive: c.is_active === 1,
    })),
  };
}

/** Formas de pagamento na ordem do usuário. */
const loadPaymentMethods = (db: SQLiteDatabase): Promise<PaymentMethodLink[]> =>
  db.getAllAsync<PaymentMethodLink>(
    'SELECT id, name, account_id AS accountId FROM payment_methods ORDER BY display_order, id'
  );

/** Tudo o que vínculo, sugestão e duplicado precisam, lido uma vez por ingestão. */
interface IngestContext {
  accounts: AccountLink[];
  cards: CardLink[];
  paymentMethods: PaymentMethodLink[];
  rules: CategoryRule[];
  history: MerchantHistory[];
  classes: Map<string, string>;
  coupleLinked: boolean;
  singleIncome: boolean;
  splitRules: CoupleSplitRule[];
  savedTxs: { id: string; amount: number; date: string; classification: string }[];
}

async function loadContext(db: SQLiteDatabase, items: ParsedNotification[]): Promise<IngestContext> {
  const times = items.map((i) => i.occurredAt);
  const from = getLocalDateISO(new Date(Math.min(...times) - DAY_MS));
  const to = getLocalDateISO(new Date(Math.max(...times) + DAY_MS));

  const [links, paymentMethods, rules, historyRows, categories, coupleLinked, splitRules, household, savedTxs] = await Promise.all([
    loadLinks(db),
    loadPaymentMethods(db),
    db.getAllAsync<{
      id: string;
      pattern: string;
      category_id: string;
      category_name: string;
      subcategory: string | null;
      match_count: number;
      last_used_at: number;
    }>('SELECT * FROM category_rules ORDER BY match_count DESC, last_used_at DESC'),
    // O histórico do estabelecimento são os lançamentos com o mesmo título (inclui os aprovados da fila)
    db.getAllAsync<{ title: string; category_id: string; subcategory: string | null; n: number }>(
      `SELECT title, category_id, subcategory, COUNT(*) AS n FROM transactions
       WHERE classification IN ('receita', 'despesa_fixa', 'despesa_variavel')
       GROUP BY title, category_id, subcategory`
    ),
    db.getAllAsync<{ id: string; classification: string }>(
      'SELECT id, classification FROM categories WHERE is_active = 1'
    ),
    isCoupleLinked(db),
    SplitRuleRepository.getAll(db),
    HouseholdRepository.get(db),
    db.getAllAsync<{ id: string; amount: number; date: string; classification: string }>(
      'SELECT id, amount, date, classification FROM transactions WHERE substr(date, 1, 10) BETWEEN ? AND ?',
      [from, to]
    ),
  ]);

  const history = new Map<string, MerchantHistory>();
  for (const row of historyRows) {
    const merchantNorm = normalizeText(row.title);
    if (!merchantNorm) continue;
    const key = `${merchantNorm}|${row.category_id}|${row.subcategory ?? ''}`;
    const entry = history.get(key);
    if (entry) entry.count += row.n;
    else history.set(key, { merchantNorm, categoryId: row.category_id, subcategory: row.subcategory, count: row.n });
  }

  return {
    ...links,
    paymentMethods,
    rules: rules.map((r) => ({
      id: r.id,
      pattern: r.pattern,
      categoryId: r.category_id,
      categoryName: r.category_name,
      subcategory: r.subcategory ?? undefined,
      matchCount: r.match_count,
      lastUsedAt: r.last_used_at,
    })),
    history: [...history.values()],
    classes: new Map(categories.map((c) => [c.id, c.classification])),
    coupleLinked,
    singleIncome: household.mode === 'single_income',
    splitRules,
    savedTxs,
  };
}

interface Suggestions {
  accountId: string | null;
  creditCardId: string | null;
  paymentMethodId: string | null;
  categoryId: string | null;
  subcategory: string | null;
  isShared: boolean;
  requiresReview: boolean;
  duplicateOfTxId: string | null;
}

function suggestFor(
  ctx: IngestContext,
  item: {
    institution: Institution;
    modality: Modality | null;
    lastDigits: string | null;
    merchantNorm: string;
    intent: NotificationIntent;
    amountCents: number;
    occurredAt: number;
  }
): Suggestions {
  const link = matchAccount(item, ctx.accounts, ctx.cards);
  const category = suggestCategory(item, ctx.rules, ctx.history, ctx.classes);
  const review = resolveReview({
    intent: item.intent,
    categoryId: category?.categoryId ?? null,
    subcategory: category?.subcategory ?? null,
    coupleLinked: ctx.coupleLinked,
    splitRules: ctx.splitRules,
    singleIncome: ctx.singleIncome,
  });
  return {
    ...link,
    paymentMethodId: suggestPaymentMethod({ ...item, ...link }, ctx.paymentMethods),
    categoryId: category?.categoryId ?? null,
    subcategory: category?.subcategory ?? null,
    ...review,
    duplicateOfTxId: findSavedDuplicate(item, ctx.savedTxs),
  };
}

const toCandidate = (r: InboxRow): CoalesceCandidate => ({
  id: r.id,
  institution: r.institution as Institution,
  amountCents: r.amount_cents,
  occurredAt: r.occurred_at,
  merchantNorm: r.merchant_norm,
});

async function insertItem(
  db: SQLiteDatabase,
  p: ParsedNotification,
  merchant: string,
  lastDigits: string | null,
  s: Suggestions,
  status: InboxStatus,
  mergedIntoId: string | null,
  now: number
): Promise<string> {
  const id = newId('ntf');
  await db.runAsync(
    `INSERT OR IGNORE INTO notification_inbox
       (id, raw_hash, source_package, institution, modality, intent, amount_cents, merchant, merchant_norm,
        last_digits, occurred_at, raw_text, status, account_id, credit_card_id, payment_method_id, category_id, subcategory,
        is_shared, requires_review, duplicate_of_tx_id, merged_into_id, created_at, updated_at)
     VALUES (${placeholders(24)})`,
    [
      id,
      p.rawHash,
      p.sourcePackage,
      p.institution,
      p.modality,
      p.intent,
      p.amountCents,
      merchant,
      normalizeText(merchant),
      lastDigits,
      p.occurredAt,
      p.rawText,
      status,
      s.accountId,
      s.creditCardId,
      s.paymentMethodId,
      s.categoryId,
      s.subcategory,
      s.isShared ? 1 : 0,
      s.requiresReview ? 1 : 0,
      s.duplicateOfTxId,
      mergedIntoId,
      now,
      now,
    ]
  );
  return id;
}

const NO_SUGGESTIONS: Suggestions = {
  accountId: null,
  creditCardId: null,
  paymentMethodId: null,
  categoryId: null,
  subcategory: null,
  isShared: false,
  requiresReview: false,
  duplicateOfTxId: null,
};

/**
 * A Wallet chegou depois do emissor: o item do emissor ganha o estabelecimento e
 * os dígitos que faltavam. Vínculo e categoria só são preenchidos se estavam vazios.
 */
async function completeIssuer(
  db: SQLiteDatabase,
  ctx: IngestContext,
  issuer: InboxRow,
  wallet: ParsedNotification,
  now: number
): Promise<void> {
  const merchant = issuer.merchant || wallet.merchant;
  const lastDigits = issuer.last_digits ?? wallet.lastDigits ?? null;
  if (merchant === issuer.merchant && lastDigits === issuer.last_digits) return;

  const s = suggestFor(ctx, {
    institution: issuer.institution as Institution,
    modality: issuer.modality as Modality | null,
    lastDigits,
    merchantNorm: normalizeText(merchant),
    intent: issuer.intent as NotificationIntent,
    amountCents: issuer.amount_cents,
    occurredAt: issuer.occurred_at,
  });
  const noLink = !issuer.account_id && !issuer.credit_card_id;
  const noCategory = !issuer.category_id;
  await db.runAsync(
    `UPDATE notification_inbox SET
       merchant = ?, merchant_norm = ?, last_digits = ?,
       account_id = ?, credit_card_id = ?, payment_method_id = ?,
       category_id = ?, subcategory = ?, is_shared = ?, requires_review = ?,
       duplicate_of_tx_id = ?, updated_at = ?
     WHERE id = ?`,
    [
      merchant,
      normalizeText(merchant),
      lastDigits,
      noLink ? s.accountId : issuer.account_id,
      noLink ? s.creditCardId : issuer.credit_card_id,
      noLink ? (s.paymentMethodId ?? issuer.payment_method_id) : issuer.payment_method_id,
      noCategory ? s.categoryId : issuer.category_id,
      noCategory ? s.subcategory : issuer.subcategory,
      noCategory ? (s.isShared ? 1 : 0) : issuer.is_shared,
      noCategory ? (s.requiresReview ? 1 : 0) : issuer.requires_review,
      issuer.duplicate_of_tx_id ?? s.duplicateOfTxId,
      now,
      issuer.id,
    ]
  );
}

async function getByIds(db: SQLiteDatabase, ids: string[]): Promise<InboxRow[]> {
  if (ids.length === 0) return [];
  return db.getAllAsync<InboxRow>(`SELECT * FROM notification_inbox WHERE id IN (${placeholders(ids.length)})`, ids);
}

/**
 * Motivo para o item ainda não poder virar lançamento, ou null se está pronto.
 * `reviewed`: o usuário conferiu o item sozinho (vale para o compartilhado, nunca
 * para transferência própria nem pagamento de fatura, que não viram lançamento comum).
 */
function notReadyReason(r: InboxRow, reviewed: boolean): string | null {
  if (r.status !== 'pending') return 'Só itens pendentes da fila podem ser aprovados.';
  if ((r.requires_review === 1 && !reviewed) || !APPROVABLE_INTENTS.has(r.intent as NotificationIntent)) {
    return 'Há itens que precisam de revisão antes de aprovar.';
  }
  if (!r.category_id) return 'Escolha a categoria de todos os itens antes de aprovar.';
  if (!r.account_id && !r.credit_card_id) return 'Escolha a conta ou o cartão de todos os itens antes de aprovar.';
  if (r.intent === 'entrada' && !r.account_id) return 'Escolha a conta que recebeu o dinheiro.';
  return null;
}

/**
 * Fila de notificações capturadas (v18). Estado só do aparelho: fora do backup e
 * do sync do casal. Toda escrita de várias linhas roda numa única transação.
 */
export const NotificationInboxRepository = {
  /**
   * Interpreta notificações cruas (do buffer nativo) e as coloca na fila:
   * descarte com motivo, deduplicação por raw_hash, fusão Wallet ↔ emissor,
   * vínculo de conta/cartão, sugestão de categoria, revisão e possível duplicado.
   */
  async ingest(
    db: SQLiteDatabase,
    raws: RawNotification[],
    options: { testMode: boolean; now?: number }
  ): Promise<IngestSummary> {
    const summary: IngestSummary = { inserted: 0, merged: 0, repeated: 0, discarded: {} };
    const parsed: ParsedNotification[] = [];
    for (const raw of raws) {
      const result = parseNotification(raw, { testMode: options.testMode });
      if (result.ok) parsed.push(result.item);
      else summary.discarded[result.reason] = (summary.discarded[result.reason] ?? 0) + 1;
    }
    if (parsed.length === 0) return summary;
    parsed.sort((a, b) => a.occurredAt - b.occurredAt);
    const now = options.now ?? Date.now();

    await db.withTransactionAsync(async () => {
      const ctx = await loadContext(db, parsed);
      for (const p of parsed) {
        const existing = await db.getFirstAsync<{ id: string }>(
          'SELECT id FROM notification_inbox WHERE raw_hash = ?',
          [p.rawHash]
        );
        if (existing) {
          summary.repeated++;
          continue;
        }

        const nearby = await db.getAllAsync<InboxRow>(
          `SELECT * FROM notification_inbox
           WHERE status = 'pending' AND amount_cents = ? AND occurred_at BETWEEN ? AND ?`,
          [p.amountCents, p.occurredAt - COALESCE_WINDOW_MS, p.occurredAt + COALESCE_WINDOW_MS]
        );
        const merchantNorm = normalizeText(p.merchant);
        const partnerId = findCoalescePartner(
          { id: '', institution: p.institution, amountCents: p.amountCents, occurredAt: p.occurredAt, merchantNorm },
          nearby.map(toCandidate)
        )?.id;
        const partner = nearby.find((r) => r.id === partnerId);

        if (partner && WALLET_INSTITUTIONS.has(p.institution)) {
          // A compra já está na fila pelo emissor: a Wallet só completa
          await insertItem(db, p, p.merchant, p.lastDigits ?? null, NO_SUGGESTIONS, 'merged', partner.id, now);
          await completeIssuer(db, ctx, partner, p, now);
          summary.merged++;
          continue;
        }

        const merchant = p.merchant || partner?.merchant || '';
        const lastDigits = p.lastDigits ?? partner?.last_digits ?? null;
        const s = suggestFor(ctx, { ...p, merchantNorm: normalizeText(merchant), lastDigits });
        const id = await insertItem(db, p, merchant, lastDigits, s, 'pending', null, now);
        summary.inserted++;

        if (partner) {
          // A Wallet chegou antes: vira parte do item do emissor
          await db.runAsync(
            "UPDATE notification_inbox SET status = 'merged', merged_into_id = ?, updated_at = ? WHERE id = ?",
            [id, now, partner.id]
          );
          summary.merged++;
        }
      }
    });
    return summary;
  },

  /** Itens aguardando decisão, do mais antigo para o mais novo. */
  async listPending(db: SQLiteDatabase): Promise<InboxItem[]> {
    const rows = await db.getAllAsync<InboxRow>(
      "SELECT * FROM notification_inbox WHERE status = 'pending' ORDER BY occurred_at ASC, id ASC"
    );
    return rows.map(mapRow);
  },

  /** Quantos itens aguardam decisão (contador discreto da Home). */
  async countPending(db: SQLiteDatabase): Promise<number> {
    const row = await db.getFirstAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM notification_inbox WHERE status = 'pending'"
    );
    return row?.n ?? 0;
  },

  /**
   * O usuário escolheu a conta ou o cartão de um item pendente. Um exclui o
   * outro; entrada de dinheiro só cai em conta. A forma de pagamento só muda se
   * deixar de combinar (crédito vai para cartão; o resto, para conta).
   */
  async updateLink(
    db: SQLiteDatabase,
    id: string,
    link: { accountId: string; creditCardId?: undefined } | { creditCardId: string; accountId?: undefined }
  ): Promise<void> {
    const [row] = await getByIds(db, [id]);
    if (!row || row.status !== 'pending') throw new Error('Item não está mais pendente na fila.');
    if (link.creditCardId) {
      if (row.intent === 'entrada') throw new Error('Uma entrada de dinheiro vai para uma conta, não para um cartão.');
      const card = await db.getFirstAsync<{ id: string }>(
        'SELECT id FROM credit_cards WHERE id = ? AND is_active = 1',
        [link.creditCardId]
      );
      if (!card) throw new Error('Cartão não encontrado.');
    } else {
      const account = await db.getFirstAsync<{ id: string }>(
        'SELECT id FROM accounts WHERE id = ? AND is_active = 1',
        [link.accountId ?? '']
      );
      if (!account) throw new Error('Conta não encontrada.');
    }
    const methods = await loadPaymentMethods(db);
    const current = methods.find((m) => m.id === row.payment_method_id);
    const fits = current !== undefined && isCreditMethodName(current.name) === Boolean(link.creditCardId);
    const paymentMethodId = fits
      ? current.id
      : suggestPaymentMethod(
          {
            intent: row.intent as NotificationIntent,
            // O aviso dizia crédito, mas a pessoa escolheu uma conta: vale a escolha
            modality: link.accountId && row.modality === 'credito' ? null : (row.modality as Modality | null),
            accountId: link.accountId ?? null,
            creditCardId: link.creditCardId ?? null,
          },
          methods
        );
    await db.runAsync(
      `UPDATE notification_inbox
       SET account_id = ?, credit_card_id = ?, payment_method_id = ?, updated_at = ? WHERE id = ?`,
      [link.accountId ?? null, link.creditCardId ?? null, paymentMethodId, Date.now(), id]
    );
  },

  /**
   * O usuário escolheu a forma de pagamento de um item pendente. Crédito leva para
   * o cartão (o do banco do aviso, ou o único cadastrado); as outras, para a conta
   * padrão da forma. Sem conta padrão, a conta já escolhida fica.
   */
  async updatePaymentMethod(db: SQLiteDatabase, id: string, paymentMethodId: string): Promise<void> {
    const [row] = await getByIds(db, [id]);
    if (!row || row.status !== 'pending') throw new Error('Item não está mais pendente na fila.');
    const method = (await loadPaymentMethods(db)).find((m) => m.id === paymentMethodId);
    if (!method) throw new Error('Forma de pagamento não encontrada.');
    const { accounts, cards } = await loadLinks(db);

    let accountId: string | null = null;
    let creditCardId: string | null = null;
    if (isCreditMethodName(method.name)) {
      if (row.intent === 'entrada') throw new Error('Uma entrada de dinheiro não usa cartão de crédito.');
      const active = cards.filter((c) => c.isActive);
      creditCardId =
        row.credit_card_id ??
        matchAccount(
          { institution: row.institution as Institution, modality: 'credito', lastDigits: row.last_digits },
          accounts,
          cards
        ).creditCardId ??
        (active.length === 1 ? active[0].id : null);
    } else {
      const linked = accounts.find((a) => a.id === method.accountId && a.isActive);
      accountId = linked?.id ?? row.account_id;
    }
    await db.runAsync(
      `UPDATE notification_inbox
       SET account_id = ?, credit_card_id = ?, payment_method_id = ?, updated_at = ? WHERE id = ?`,
      [accountId, creditCardId, method.id, Date.now(), id]
    );
  },

  /**
   * O usuário escolheu (ou trocou) a categoria de um item pendente. A divisão do
   * casal e a revisão são recalculadas pela nova categoria.
   */
  async updateSuggestion(
    db: SQLiteDatabase,
    id: string,
    choice: { categoryId: string; subcategory: string | null }
  ): Promise<void> {
    const [row] = await getByIds(db, [id]);
    if (!row || row.status !== 'pending') throw new Error('Item não está mais pendente na fila.');
    const review = resolveReview({
      intent: row.intent as NotificationIntent,
      categoryId: choice.categoryId,
      subcategory: choice.subcategory,
      coupleLinked: await isCoupleLinked(db),
      splitRules: await SplitRuleRepository.getAll(db),
    });
    // Com uma renda só, a categoria não decide nada: vale o interruptor "Gasto da casa"
    if ((await HouseholdRepository.get(db)).mode === 'single_income') review.isShared = row.is_shared === 1;
    await db.runAsync(
      `UPDATE notification_inbox
       SET category_id = ?, subcategory = ?, is_shared = ?, requires_review = ?, updated_at = ?
       WHERE id = ?`,
      [choice.categoryId, choice.subcategory, review.isShared ? 1 : 0, review.requiresReview ? 1 : 0, Date.now(), id]
    );
  },

  /** Interruptor "Gasto da casa" (casal com uma renda só). */
  async setShared(db: SQLiteDatabase, id: string, shared: boolean): Promise<void> {
    const result = await db.runAsync(
      "UPDATE notification_inbox SET is_shared = ?, updated_at = ? WHERE id = ? AND status = 'pending'",
      [shared ? 1 : 0, Date.now(), id]
    );
    if (result.changes === 0) throw new Error('Item não está mais pendente na fila.');
  },

  /**
   * Aprova os itens num único lote atômico: ou todos viram lançamento (com o
   * saldo ajustado pelas regras de sempre), ou nada muda. Devolve o id do lote,
   * usado para desfazer.
   */
  async approve(db: SQLiteDatabase, ids: string[], options: { reviewed?: boolean } = {}): Promise<string> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) throw new Error('Nenhum item selecionado.');
    // Compartilhado nunca vai em lote sem conferência (UX Híbrida Calma)
    if (options.reviewed && unique.length > 1) {
      throw new Error('Itens que pedem revisão são aprovados um por vez.');
    }
    const batchId = newId('batch');

    await db.withTransactionAsync(async () => {
      const items = await getByIds(db, unique);
      if (items.length !== unique.length) throw new Error('Algum item não está mais na fila.');
      const events = await EventRepository.getAll(db);
      // Revisão primeiro: é o motivo que o usuário precisa ver antes da categoria
      const reasons = items
        .map((item) => notReadyReason(item, options.reviewed === true))
        .filter((r): r is string => r !== null);
      const reason = reasons.find((r) => r.includes('revisão')) ?? reasons[0];
      if (reason) throw new Error(reason);

      const categories = await db.getAllAsync<{
        id: string;
        name: string;
        icon: string;
        color: string;
        classification: string;
      }>(
        `SELECT id, name, icon, color, classification FROM categories WHERE id IN (${placeholders(items.length)})`,
        items.map((i) => i.category_id as string)
      );
      const byId = new Map(categories.map((c) => [c.id, c]));
      const methodById = new Map((await loadPaymentMethods(db)).map((m) => [m.id, m]));
      const now = Date.now();

      for (const item of items.sort((a, b) => a.occurred_at - b.occurred_at)) {
        const category = byId.get(item.category_id as string);
        if (!category) throw new Error('A categoria de um dos itens não existe mais.');
        const method = item.payment_method_id ? methodById.get(item.payment_method_id) : undefined;
        const isIncome = item.intent === 'entrada';
        const classification = category.classification as TransactionClassification;
        if (isIncome ? classification !== 'receita' : !isExpenseClassification(classification)) {
          throw new Error(`A categoria "${category.name}" não combina com o tipo do item.`);
        }

        const tx = await TransactionRepository.insertWithinTransaction(
          db,
          {
            title: item.merchant || INSTITUTION_LABELS[item.institution as Institution],
            amount: fromCents(item.amount_cents),
            date: localDateTime(item.occurred_at),
            classification,
            categoryId: category.id,
            categoryName: category.name,
            categoryIcon: category.icon,
            categoryColor: category.color,
            subcategory: item.subcategory ?? undefined,
            accountId: item.credit_card_id ? undefined : (item.account_id ?? undefined),
            creditCardId: item.credit_card_id ?? undefined,
            paymentMethodId: method?.id,
            paymentMethodName: method?.name,
            isShared: item.is_shared === 1,
            // Compra feita durante uma viagem já entra nela
            eventId:
              classification === 'despesa_variavel'
                ? eventForDate(events, localDateTime(item.occurred_at).slice(0, 10))?.id
                : undefined,
          },
          { resolveAccount: false }
        );
        await db.runAsync(
          `UPDATE notification_inbox
           SET status = 'approved', transaction_id = ?, approval_batch_id = ?, updated_at = ?
           WHERE id = ?`,
          [tx.id, batchId, now, item.id]
        );
      }
    });
    return batchId;
  },

  /** Desfaz um lote: apaga os lançamentos (revertendo saldos) e devolve os itens à fila. */
  async undoBatch(db: SQLiteDatabase, batchId: string): Promise<void> {
    await db.withTransactionAsync(async () => {
      const items = await db.getAllAsync<{ id: string; transaction_id: string | null }>(
        "SELECT id, transaction_id FROM notification_inbox WHERE approval_batch_id = ? AND status = 'approved'",
        [batchId]
      );
      if (items.length === 0) throw new Error('Este lote já foi desfeito ou não existe.');
      const now = Date.now();
      for (const item of items) {
        if (item.transaction_id) await TransactionRepository.deleteWithinTransaction(db, item.transaction_id);
        await db.runAsync(
          `UPDATE notification_inbox
           SET status = 'pending', transaction_id = NULL, approval_batch_id = NULL, updated_at = ?
           WHERE id = ?`,
          [now, item.id]
        );
      }
    });
  },

  /** Tira itens pendentes da fila sem criar lançamento. */
  async dismiss(db: SQLiteDatabase, ids: string[]): Promise<void> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return;
    await db.runAsync(
      `UPDATE notification_inbox SET status = 'dismissed', updated_at = ?
       WHERE status = 'pending' AND id IN (${placeholders(unique.length)})`,
      [Date.now(), ...unique]
    );
  },
};
