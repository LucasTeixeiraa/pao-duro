import { SQLiteDatabase } from 'expo-sqlite';
import initialUserBackup from '../data/initialUserBackup.json';

/**
 * Schema único do Pão Duro.
 *
 * Substitui as antigas migrações v1–v7: um banco novo nasce direto neste formato.
 * Mudanças futuras de schema entram como migrações em `migrations/index.ts`,
 * com versão maior que SCHEMA_BASELINE_VERSION.
 */
export const SCHEMA_BASELINE_VERSION = 8;

/** Última versão do esquema antigo de migrações (bancos nela são atualizados no lugar). */
export const LAST_LEGACY_VERSION = 7;

export const TRANSFER_CATEGORY_ID = 'cat-transferencia';
export const ADJUSTMENT_CATEGORY_ID = 'cat-ajuste';
export const INVOICE_CATEGORY_ID = 'cat-fatura';

/** Categorias técnicas: existem no banco para os lançamentos, mas nunca aparecem para o usuário. */
export const TECHNICAL_CATEGORY_IDS = [TRANSFER_CATEGORY_ID, ADJUSTMENT_CATEGORY_ID, INVOICE_CATEGORY_ID];

export async function addColumnIfNotExists(
  db: SQLiteDatabase,
  table: string,
  column: string,
  typeDef: string
): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(${table})`
  );
  if (!columns.some((col) => col.name === column)) {
    await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${typeDef}`);
  }
}

/**
 * Orçamento da casa (v23): tetos combinados pelo casal. A chave é o nome da categoria
 * normalizado (ou 'total'), porque os ids das categorias mudam de um aparelho para o
 * outro. A remoção é lógica para chegar ao outro lado.
 */
export const HOUSE_BUDGETS_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS house_budgets (
      key TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      amount REAL NOT NULL,
      updated_at INTEGER NOT NULL,
      is_deleted INTEGER NOT NULL DEFAULT 0
    );
`;

/** Viagens e eventos (v24): período com orçamento próprio. Só deste aparelho (fora do arquivo do casal). */
export const SPENDING_EVENTS_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS spending_events (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      budget REAL,
      color TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
`;

/**
 * Contas fixas ignoradas (v25): vencimentos que a pessoa disse que não vai pagar.
 * Sem chave estrangeira: um `INSERT OR REPLACE` na fixa apagaria as ignoradas em cascata.
 * Quem limpa é o `FixedExpenseRepository`, ao excluir a fixa.
 */
export const FIXED_EXPENSE_SKIPS_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS fixed_expense_skips (
      fixed_expense_id TEXT NOT NULL,
      due_date TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (fixed_expense_id, due_date)
    );
`;

/**
 * Captura de notificações (v18): fila de notificações interpretadas aguardando
 * aprovação. Estado só do aparelho: fora do backup e do sync do casal, limpa em
 * reset/restauração. Valores em centavos inteiros; horários em ms.
 */
export const NOTIFICATION_INBOX_TABLE_SQL = `
    CREATE TABLE IF NOT EXISTS notification_inbox (
      id TEXT PRIMARY KEY,
      raw_hash TEXT NOT NULL UNIQUE,
      source_package TEXT NOT NULL,
      institution TEXT NOT NULL,
      modality TEXT,
      intent TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      merchant TEXT NOT NULL DEFAULT '',
      merchant_norm TEXT NOT NULL DEFAULT '',
      last_digits TEXT,
      occurred_at INTEGER NOT NULL,
      raw_text TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'dismissed', 'merged')),
      account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      credit_card_id TEXT REFERENCES credit_cards(id) ON DELETE SET NULL,
      category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
      subcategory TEXT,
      is_shared INTEGER NOT NULL DEFAULT 0,
      requires_review INTEGER NOT NULL DEFAULT 0,
      duplicate_of_tx_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
      merged_into_id TEXT,
      transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
      approval_batch_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      payment_method_id TEXT REFERENCES payment_methods(id) ON DELETE SET NULL
    );
`;

export const NOTIFICATION_INBOX_INDEXES_SQL = `
    CREATE INDEX IF NOT EXISTS idx_inbox_status_occurred ON notification_inbox(status, occurred_at DESC);
    CREATE INDEX IF NOT EXISTS idx_inbox_occurred ON notification_inbox(occurred_at);
    CREATE INDEX IF NOT EXISTS idx_inbox_batch ON notification_inbox(approval_batch_id) WHERE approval_batch_id IS NOT NULL;
`;

/** Tabelas do schema atual (sem índices/triggers). Fonte das colunas reparadas por `ensureSchemaColumns`. */
export const TABLES_SQL = `
    -- Contas bancárias, vouchers e dinheiro físico
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('checking', 'voucher', 'cash', 'investment')),
      balance REAL NOT NULL DEFAULT 0,
      color TEXT NOT NULL DEFAULT '#10B981',
      icon TEXT NOT NULL DEFAULT 'account-balance',
      is_favorite INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      -- v18: vínculo da captura de notificações (nubank, itau, swile…; conta/voucher/total)
      institution TEXT,
      modality TEXT
    );

    -- Categorias. account_id = conta padrão da categoria (saldo automático no lançamento)
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      classification TEXT NOT NULL CHECK(classification IN ('receita','despesa_fixa','despesa_variavel')),
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      budget_limit REAL,
      favorite_subcategory TEXT,
      display_order INTEGER NOT NULL DEFAULT 0,
      include_in_couple_income INTEGER NOT NULL DEFAULT 1,
      account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS category_subcategories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id TEXT NOT NULL,
      name TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payment_methods (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      is_favorite INTEGER NOT NULL DEFAULT 0,
      display_order INTEGER NOT NULL DEFAULT 0,
      account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS credit_cards (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      last_digits TEXT,
      credit_limit REAL NOT NULL,
      closing_day INTEGER NOT NULL,
      due_day INTEGER NOT NULL,
      color TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'card-outline',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      -- legado, sem uso: o app não lê nem grava (a fatura usa cat-fatura). Fica porque o
      -- SQLite não remove coluna com REFERENCES sem reconstruir a tabela.
      payment_category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
      -- v18: emissor, para a notificação de compra no crédito achar o cartão
      institution TEXT
    );

    -- Caixinhas / metas, vinculadas a uma conta
    CREATE TABLE IF NOT EXISTS savings_goals (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      target_amount REAL NOT NULL,
      current_amount REAL NOT NULL DEFAULT 0,
      target_date TEXT,
      color TEXT NOT NULL,
      icon TEXT NOT NULL,
      is_completed INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      yield_label TEXT,
      -- v20: aporte programado (valor fixo por mês, dia e conta de origem)
      auto_amount REAL,
      auto_day INTEGER,
      auto_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      -- v21: fixa anual que esta caixinha provisiona
      provision_fixed_id TEXT REFERENCES fixed_expenses(id) ON DELETE SET NULL
    );

    -- Lançamentos: receitas, despesas e transferências internas
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      classification TEXT NOT NULL,
      category_id TEXT NOT NULL,
      category_name TEXT NOT NULL,
      category_icon TEXT NOT NULL,
      category_color TEXT NOT NULL,
      subcategory TEXT,
      payment_method_id TEXT,
      payment_method_name TEXT,
      credit_card_id TEXT,
      is_fixed INTEGER NOT NULL DEFAULT 0,
      fixed_expense_id TEXT,
      created_at INTEGER NOT NULL,
      import_hash TEXT,
      external_id TEXT,
      receipt_uri TEXT,
      installment_group_id TEXT,
      installment_number INTEGER,
      total_installments INTEGER,
      account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      destination_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      savings_goal_id TEXT REFERENCES savings_goals(id) ON DELETE SET NULL,
      transfer_type TEXT CHECK (transfer_type IS NULL OR transfer_type IN ('bank_to_bank', 'bank_to_vault', 'vault_to_bank', 'bank_to_cash', 'cash_to_bank')),
      is_shared INTEGER NOT NULL DEFAULT 0,
      paid_by TEXT NOT NULL DEFAULT 'me' CHECK (paid_by IN ('me', 'partner')),
      custom_my_weight_pct REAL,
      custom_partner_weight_pct REAL,
      settlement_id TEXT,
      closure_id TEXT,
      -- v17: última edição de conteúdo (ms). NULL = nunca editado; leia COALESCE(updated_at, created_at)
      updated_at INTEGER,
      -- v23: gasto da casa com uma renda só ('house' | 'received'). NULL = dividido ou só meu
      house_funding TEXT,
      event_id TEXT,
      FOREIGN KEY (category_id) REFERENCES categories(id),
      FOREIGN KEY (credit_card_id) REFERENCES credit_cards(id)
    );

    CREATE TABLE IF NOT EXISTS fixed_expenses (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      category_id TEXT NOT NULL,
      category_name TEXT NOT NULL,
      category_icon TEXT NOT NULL,
      category_color TEXT NOT NULL,
      subcategory TEXT,
      payment_method_id TEXT,
      payment_method_name TEXT,
      recurrence TEXT NOT NULL,
      custom_interval_months INTEGER,
      due_day INTEGER NOT NULL,
      duration_mode TEXT NOT NULL,
      duration_months INTEGER,
      end_date TEXT,
      start_date TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS credit_card_invoices (
      id TEXT PRIMARY KEY,
      credit_card_id TEXT NOT NULL,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      due_date TEXT NOT NULL,
      total_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed','paid','partial')),
      created_at INTEGER NOT NULL,
      FOREIGN KEY (credit_card_id) REFERENCES credit_cards(id)
    );

    CREATE TABLE IF NOT EXISTS invoice_payments (
      id TEXT PRIMARY KEY,
      credit_card_id TEXT NOT NULL,
      invoice_id TEXT NOT NULL,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      note TEXT,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (credit_card_id) REFERENCES credit_cards(id),
      FOREIGN KEY (invoice_id) REFERENCES credit_card_invoices(id)
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- Regras de auto-categorização
    CREATE TABLE IF NOT EXISTS category_rules (
      id TEXT PRIMARY KEY,
      pattern TEXT NOT NULL UNIQUE,
      category_id TEXT NOT NULL,
      category_name TEXT NOT NULL,
      subcategory TEXT,
      payment_method_id TEXT,
      payment_method_name TEXT,
      match_count INTEGER NOT NULL DEFAULT 1,
      last_used_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tags (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL DEFAULT '#6366F1',
      icon TEXT NOT NULL DEFAULT 'pricetag-outline',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transaction_tags (
      transaction_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      PRIMARY KEY (transaction_id, tag_id),
      FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
      FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
    );

    -- Fechamento mensal do casal (rateio ponderado pela renda e quitação)
    CREATE TABLE IF NOT EXISTS couple_settlements (
      id TEXT PRIMARY KEY,
      month_key TEXT NOT NULL UNIQUE,
      my_calculated_income REAL NOT NULL DEFAULT 0,
      my_override_income REAL,
      partner_income REAL NOT NULL DEFAULT 0,
      my_weight_pct REAL NOT NULL DEFAULT 50,
      partner_weight_pct REAL NOT NULL DEFAULT 50,
      is_manual_weight INTEGER NOT NULL DEFAULT 0,
      my_paid_total REAL NOT NULL DEFAULT 0,
      partner_paid_total REAL NOT NULL DEFAULT 0,
      net_receiver TEXT,
      net_settlement_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'settled')),
      settlement_transaction_id TEXT,
      settled_at INTEGER,
      updated_at INTEGER NOT NULL
    );

    -- Metas do casal (v10): cada aparelho grava o próprio aporte; o do outro vem do sync
    CREATE TABLE IF NOT EXISTS couple_goals (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      target_amount REAL NOT NULL CHECK (target_amount > 0),
      target_date TEXT,
      icon TEXT NOT NULL DEFAULT 'heart',
      color TEXT NOT NULL DEFAULT '#8B5CF6',
      my_contributed REAL NOT NULL DEFAULT 0,
      partner_contributed REAL NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      is_deleted INTEGER NOT NULL DEFAULT 0
    );

    -- Regras de divisão do casal (v14): subcategory '' = categoria inteira; não sincronizam
    CREATE TABLE IF NOT EXISTS couple_split_rules (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      subcategory TEXT NOT NULL DEFAULT '',
      mode TEXT NOT NULL CHECK (mode IN ('proportional', 'fixed')),
      my_pct REAL CHECK (my_pct IS NULL OR (my_pct >= 0 AND my_pct <= 100)),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (category_id, subcategory)
    );

    -- Lotes de fechamento (v15): acerto do casal por período e fechamento do mês.
    -- transactions.closure_id em banco antigo é acrescentada por ensureSchemaColumns
    -- antes dos índices.
    CREATE TABLE IF NOT EXISTS closures (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('couple_settlement', 'month_close')),
      scope_mode TEXT NOT NULL CHECK (scope_mode IN ('open_until', 'custom_range', 'legacy_month')),
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'reverted')),
      item_count INTEGER NOT NULL DEFAULT 0,
      my_paid REAL NOT NULL DEFAULT 0,
      partner_paid REAL NOT NULL DEFAULT 0,
      net_receiver TEXT CHECK (net_receiver IS NULL OR net_receiver IN ('me', 'partner', 'none')),
      net_amount REAL NOT NULL DEFAULT 0,
      transfer_transaction_id TEXT,
      account_id TEXT,
      snapshot_json TEXT,
      created_at INTEGER NOT NULL,
      confirmed_at INTEGER
    );

    -- Sync do casal (v17): gastos em comum excluídos (ou que deixaram de ser em comum)
    -- neste aparelho. Viajam no payload como isDeleted para o outro lado não ressuscitar
    -- o item. Estado só do aparelho: fora do backup e limpo em reset/restauração.
    CREATE TABLE IF NOT EXISTS sync_tombstones (
      id TEXT PRIMARY KEY,
      deleted_at INTEGER NOT NULL
    );
${HOUSE_BUDGETS_TABLE_SQL}${SPENDING_EVENTS_TABLE_SQL}${FIXED_EXPENSE_SKIPS_TABLE_SQL}${NOTIFICATION_INBOX_TABLE_SQL}`;

export interface SchemaColumn {
  name: string;
  /** Tipo + restrições, como declarado no CREATE TABLE. */
  definition: string;
}

const TABLE_CONSTRAINT = /^(CONSTRAINT|PRIMARY\s+KEY|UNIQUE|CHECK|FOREIGN\s+KEY)\b/i;

/** Divide o corpo do CREATE TABLE nas vírgulas de nível zero (fora de parênteses e de aspas). */
function splitTopLevel(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quoted = false;
  let current = '';
  for (const ch of body) {
    if (ch === "'") quoted = !quoted;
    if (!quoted && ch === '(') depth++;
    if (!quoted && ch === ')') depth--;
    if (!quoted && depth === 0 && ch === ',') {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts.map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** Lê, de um script de CREATE TABLE, as colunas declaradas em cada tabela. */
export function parseTableColumns(sql: string): Map<string, SchemaColumn[]> {
  const clean = sql.replace(/^\s*--.*$/gm, '');
  const tables = new Map<string, SchemaColumn[]>();
  const header = /CREATE TABLE IF NOT EXISTS (\w+)\s*\(/gi;
  let match: RegExpExecArray | null;
  while ((match = header.exec(clean))) {
    let depth = 1;
    let end = header.lastIndex;
    while (depth > 0 && end < clean.length) {
      if (clean[end] === '(') depth++;
      if (clean[end] === ')') depth--;
      end++;
    }
    const body = clean.slice(header.lastIndex, end - 1);
    const columns = splitTopLevel(body)
      .filter((item) => !TABLE_CONSTRAINT.test(item))
      .map((item) => {
        const [name, ...definition] = item.split(' ');
        return { name, definition: definition.join(' ') };
      });
    tables.set(match[1], columns);
  }
  return tables;
}

const SCHEMA_COLUMNS = parseTableColumns(TABLES_SQL);

/** SQLite só aceita ADD COLUMN sem PK/UNIQUE, e NOT NULL precisa de DEFAULT constante. */
function canAddColumn(definition: string): boolean {
  if (/PRIMARY\s+KEY|UNIQUE/i.test(definition)) return false;
  if (/DEFAULT\s*(\(|CURRENT_)/i.test(definition)) return false;
  if (/NOT\s+NULL/i.test(definition) && !/DEFAULT/i.test(definition)) return false;
  return true;
}

/**
 * Garante que toda coluna declarada em TABLES_SQL exista no banco (idempotente).
 *
 * Bancos de aparelhos reais podem ter a mesma versão com tabelas diferentes: a v7
 * do APK v2.0 não criava payment_methods.account_id (a v7 foi reeditada depois sem
 * mudar o número), e o boot quebrava em "no such column: account_id" no índice.
 * Por isso o reparo compara com PRAGMA table_info em vez de confiar na versão, e
 * roda antes de qualquer índice, UPDATE ou migração que use essas colunas.
 * ADD COLUMN só acrescenta: nenhum dado existente é alterado.
 */
export async function ensureSchemaColumns(db: SQLiteDatabase): Promise<string[]> {
  const added: string[] = [];
  for (const [table, columns] of SCHEMA_COLUMNS) {
    const existing = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
    if (existing.length === 0) continue; // tabela ausente: o CREATE TABLE IF NOT EXISTS cria
    const names = new Set(existing.map((c) => c.name));
    for (const column of columns) {
      if (names.has(column.name)) continue;
      if (!canAddColumn(column.definition)) {
        console.warn(`Coluna ${table}.${column.name} ausente e não pode ser adicionada.`);
        continue;
      }
      await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column.name} ${column.definition}`);
      added.push(`${table}.${column.name}`);
    }
  }
  return added;
}

/**
 * Cria todas as tabelas, índices e triggers e repara colunas ausentes (idempotente).
 * Roda em todo boot. Deve ser chamada dentro de uma transação aberta.
 */
export async function createSchema(db: SQLiteDatabase): Promise<void> {
  // ─── Tabelas ───────────────────────────────────────────────────────────────
  await db.execAsync(TABLES_SQL);

  // ─── Colunas ausentes em bancos vindos de versões anteriores ───────────────
  // Precisa vir antes dos índices: vários deles usam account_id.
  await ensureSchemaColumns(db);

  // ─── Índices ───────────────────────────────────────────────────────────────
  await db.execAsync(`
    -- Lançamentos: período, linha do tempo e agregações
    -- (date / substr(date) / category_id / credit_card_id isolados são cobertos
    -- pelos índices compostos abaixo; removidos na v12)
    CREATE INDEX IF NOT EXISTS idx_tx_date_classification_amount ON transactions(date, classification, amount);
    CREATE INDEX IF NOT EXISTS idx_tx_date_category_amount ON transactions(date, category_id, classification, amount);
    CREATE INDEX IF NOT EXISTS idx_tx_month_classification ON transactions(substr(date, 1, 7), classification);
    CREATE INDEX IF NOT EXISTS idx_tx_timeline ON transactions(date DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tx_category_timeline ON transactions(category_id, date DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tx_card_date ON transactions(credit_card_id, date) WHERE credit_card_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_tx_payment_method ON transactions(payment_method_id) WHERE payment_method_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_tx_fixed_expense ON transactions(fixed_expense_id) WHERE fixed_expense_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_tx_installment_group ON transactions(installment_group_id) WHERE installment_group_id IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_tx_import_hash ON transactions(import_hash) WHERE import_hash IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_tx_external_id ON transactions(external_id) WHERE external_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_tx_account ON transactions(account_id) WHERE account_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_tx_dest_account ON transactions(destination_account_id) WHERE destination_account_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_tx_savings_goal ON transactions(savings_goal_id) WHERE savings_goal_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_tx_shared_month ON transactions(substr(date, 1, 7), is_shared) WHERE is_shared = 1;

    -- Cartões e faturas
    CREATE INDEX IF NOT EXISTS idx_invoices_card_status_end ON credit_card_invoices(credit_card_id, status, period_end DESC);
    CREATE INDEX IF NOT EXISTS idx_invoice_payments_invoice ON invoice_payments(invoice_id);
    CREATE INDEX IF NOT EXISTS idx_invoice_payments_card ON invoice_payments(credit_card_id);
    CREATE INDEX IF NOT EXISTS idx_credit_cards_account ON credit_cards(account_id);

    -- Catálogos
    CREATE INDEX IF NOT EXISTS idx_categories_display_order ON categories(display_order ASC, name ASC);
    CREATE INDEX IF NOT EXISTS idx_categories_account ON categories(account_id) WHERE account_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_category_subcategories_cat ON category_subcategories(category_id, display_order ASC, id ASC);
    CREATE INDEX IF NOT EXISTS idx_payment_methods_display_order ON payment_methods(display_order ASC, name ASC);
    CREATE INDEX IF NOT EXISTS idx_payment_methods_account ON payment_methods(account_id);
    CREATE INDEX IF NOT EXISTS idx_fixed_expenses_active_due ON fixed_expenses(active, due_day ASC);
    CREATE INDEX IF NOT EXISTS idx_fixed_expenses_due_title ON fixed_expenses(due_day ASC, title ASC);
    CREATE INDEX IF NOT EXISTS idx_rules_pattern ON category_rules(pattern);
    CREATE INDEX IF NOT EXISTS idx_tags_name_nocase ON tags(name COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS idx_tx_tags_tag ON transaction_tags(tag_id);

    -- Contas, caixinhas e casal
    CREATE INDEX IF NOT EXISTS idx_accounts_order ON accounts(is_active DESC, display_order ASC, name ASC);
    CREATE INDEX IF NOT EXISTS idx_savings_goals_completed ON savings_goals(is_completed, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_savings_goals_account ON savings_goals(account_id);
    CREATE INDEX IF NOT EXISTS idx_couple_settlements_month ON couple_settlements(month_key);

    -- Fechamento (mesmos da v15; repetidos aqui para reparar bancos com a versão já marcada)
    CREATE INDEX IF NOT EXISTS idx_closures_kind_status ON closures(kind, status, period_end);
    CREATE INDEX IF NOT EXISTS idx_transactions_shared_open ON transactions(is_shared, settlement_id, date);
    CREATE INDEX IF NOT EXISTS idx_transactions_closure ON transactions(closure_id) WHERE closure_id IS NOT NULL;
${NOTIFICATION_INBOX_INDEXES_SQL}
  `);

  // ─── Triggers: mantêm os dados desnormalizados em sincronia ────────────────
  await db.execAsync(`
    CREATE TRIGGER IF NOT EXISTS trg_sync_category_on_transactions
    AFTER UPDATE OF name, icon, color ON categories
    FOR EACH ROW
    BEGIN
      UPDATE transactions
      SET category_name = NEW.name, category_icon = NEW.icon, category_color = NEW.color
      WHERE category_id = NEW.id;
      UPDATE fixed_expenses
      SET category_name = NEW.name, category_icon = NEW.icon, category_color = NEW.color
      WHERE category_id = NEW.id;
    END;

    CREATE TRIGGER IF NOT EXISTS trg_sync_payment_method_on_transactions
    AFTER UPDATE OF name ON payment_methods
    FOR EACH ROW
    BEGIN
      UPDATE transactions SET payment_method_name = NEW.name WHERE payment_method_id = NEW.id;
      UPDATE fixed_expenses SET payment_method_name = NEW.name WHERE payment_method_id = NEW.id;
    END;
  `);

  await createCoupleSyncTriggers(db);
  await createHouseFundingTrigger(db);
}

/** Agora em ms dentro do SQLite (mesma escala do Date.now()). */
const NOW_MS_SQL = "CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)";

/**
 * Triggers do sync do casal (v17), idempotentes:
 * - edição de conteúdo carimba `updated_at` (sempre maior que o anterior, mesmo no
 *   mesmo milissegundo). Quem grava `updated_at` explicitamente (o merge) não é recarimbado;
 * - excluir um gasto em comum, ou deixar de dividi-lo, grava o tombstone;
 * - voltar a existir como gasto em comum apaga o tombstone.
 */
export async function createCoupleSyncTriggers(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TRIGGER IF NOT EXISTS trg_tx_touch_updated_at
    AFTER UPDATE OF title, description, amount, date, classification, category_id, subcategory,
      paid_by, custom_my_weight_pct, custom_partner_weight_pct, is_shared ON transactions
    FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at
    BEGIN
      UPDATE transactions
      SET updated_at = MAX(${NOW_MS_SQL}, COALESCE(OLD.updated_at, OLD.created_at) + 1)
      WHERE id = NEW.id;
    END;

    CREATE TRIGGER IF NOT EXISTS trg_tx_shared_tombstone_delete
    AFTER DELETE ON transactions
    FOR EACH ROW WHEN OLD.is_shared = 1
    BEGIN
      INSERT OR REPLACE INTO sync_tombstones (id, deleted_at) VALUES (OLD.id, ${NOW_MS_SQL});
    END;

    CREATE TRIGGER IF NOT EXISTS trg_tx_shared_tombstone_unshare
    AFTER UPDATE OF is_shared ON transactions
    FOR EACH ROW WHEN OLD.is_shared = 1 AND NEW.is_shared = 0
    BEGIN
      INSERT OR REPLACE INTO sync_tombstones (id, deleted_at) VALUES (OLD.id, ${NOW_MS_SQL});
    END;

    CREATE TRIGGER IF NOT EXISTS trg_tx_shared_tombstone_clear_insert
    AFTER INSERT ON transactions
    FOR EACH ROW WHEN NEW.is_shared = 1
    BEGIN
      DELETE FROM sync_tombstones WHERE id = NEW.id;
    END;

    CREATE TRIGGER IF NOT EXISTS trg_tx_shared_tombstone_clear_share
    AFTER UPDATE OF is_shared ON transactions
    FOR EACH ROW WHEN OLD.is_shared = 0 AND NEW.is_shared = 1
    BEGIN
      DELETE FROM sync_tombstones WHERE id = NEW.id;
    END;
  `);
}

/** Trocar só a origem do dinheiro de um gasto da casa (v23) também é edição: precisa viajar. */
export async function createHouseFundingTrigger(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TRIGGER IF NOT EXISTS trg_tx_touch_house_funding
    AFTER UPDATE OF house_funding ON transactions
    FOR EACH ROW WHEN NEW.updated_at IS OLD.updated_at AND NEW.house_funding IS NOT OLD.house_funding
    BEGIN
      UPDATE transactions
      SET updated_at = MAX(${NOW_MS_SQL}, COALESCE(OLD.updated_at, OLD.created_at) + 1)
      WHERE id = NEW.id;
    END;
  `);
}

const DEFAULT_TAGS: [string, string, string, string][] = [
  ['tag-viagem', 'Viagem', '#06B6D4', 'airplane-outline'],
  ['tag-reforma', 'Reforma', '#F59E0B', 'hammer-outline'],
  ['tag-trabalho', 'Trabalho', '#8B5CF6', 'briefcase-outline'],
  ['tag-lazer', 'Passeio', '#10B981', 'happy-outline'],
];

/** Garante a categoria técnica usada por toda transferência interna. */
export async function ensureTransferCategory(db: SQLiteDatabase): Promise<void> {
  await db.runAsync(
    `INSERT OR IGNORE INTO categories (
       id, name, classification, icon, color, budget_limit, favorite_subcategory, display_order
     ) VALUES (?, 'Transferência Interna', 'despesa_variavel', 'swap-horiz', '#06B6D4', NULL, NULL, 999)`,
    [TRANSFER_CATEGORY_ID]
  );
}

/** Garante a categoria técnica dos ajustes manuais de saldo. */
export async function ensureAdjustmentCategory(db: SQLiteDatabase): Promise<void> {
  await db.runAsync(
    `INSERT OR IGNORE INTO categories (
       id, name, classification, icon, color, budget_limit, favorite_subcategory, display_order
     ) VALUES (?, 'Ajuste de Saldo', 'despesa_variavel', 'tune', '#94A3B8', NULL, NULL, 1000)`,
    [ADJUSTMENT_CATEGORY_ID]
  );
}

/** Garante a categoria técnica dos lançamentos de pagamento de fatura. */
export async function ensureInvoiceCategory(db: SQLiteDatabase): Promise<void> {
  await db.runAsync(
    `INSERT OR IGNORE INTO categories (
       id, name, classification, icon, color, budget_limit, favorite_subcategory, display_order
     ) VALUES (?, 'Fatura do Cartão', 'despesa_variavel', 'credit-card', '#94A3B8', NULL, NULL, 1001)`,
    [INVOICE_CATEGORY_ID]
  );
}

/**
 * Ajustes de saldo antigos eram gravados como receita/despesa em "Gastos Diversos"
 * e inflavam os relatórios. Converte para o tipo próprio (valor com sinal),
 * sem mexer no saldo das contas: o efeito no saldo é o mesmo. Idempotente.
 */
export async function normalizeLegacyAdjustments(db: SQLiteDatabase): Promise<void> {
  await ensureAdjustmentCategory(db);
  await db.runAsync(
    `UPDATE transactions
     SET amount = CASE WHEN classification = 'receita' THEN ABS(amount) ELSE -ABS(amount) END,
         classification = 'ajuste_saldo',
         category_id = ?, category_name = 'Ajuste de Saldo', category_icon = 'tune', category_color = '#94A3B8',
         subcategory = NULL, is_shared = 0, paid_by = 'me',
         custom_my_weight_pct = NULL, custom_partner_weight_pct = NULL
     WHERE id LIKE 'tx-adj-%' AND classification != 'ajuste_saldo'`,
    [ADJUSTMENT_CATEGORY_ID]
  );
}

/**
 * Formas de pagamento padrão, só se não houver nenhuma (backup antigo sem elas): o
 * Lançar e a fila de avisos ficariam sem o que escolher. O app nunca deixa apagar a última.
 */
export async function ensurePaymentMethods(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ count: number }>('SELECT count(*) AS count FROM payment_methods');
  if (row && row.count > 0) return;
  for (const pm of initialUserBackup.paymentMethods) {
    await db.runAsync(
      `INSERT OR IGNORE INTO payment_methods (id, name, icon, color, is_favorite, display_order)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [pm.id, pm.name, pm.icon, pm.color, pm.isFavorite ? 1 : 0, pm.order]
    );
  }
}

/**
 * Dados mínimos para o app funcionar: categoria de transferência,
 * tags padrão, formas de pagamento e contas iniciais. Só preenche o que estiver faltando (idempotente).
 * Roda na criação do banco e depois de toda restauração de backup.
 */
export async function seedEssentials(db: SQLiteDatabase): Promise<void> {
  const now = Date.now();

  await ensureTransferCategory(db);
  await ensureInvoiceCategory(db);
  await normalizeLegacyAdjustments(db);

  const tagCount = await db.getFirstAsync<{ count: number }>(
    'SELECT count(*) AS count FROM tags'
  );
  if (!tagCount || tagCount.count === 0) {
    for (const [id, name, color, icon] of DEFAULT_TAGS) {
      await db.runAsync(
        'INSERT OR IGNORE INTO tags (id, name, color, icon, created_at) VALUES (?, ?, ?, ?, ?)',
        [id, name, color, icon, now]
      );
    }
  }

  await ensurePaymentMethods(db);

  const accountCount = await db.getFirstAsync<{ count: number }>(
    'SELECT count(*) AS count FROM accounts'
  );
  if (!accountCount || accountCount.count === 0) {
    // Contas genéricas, sem marca de banco: cada pessoa renomeia ou cria as suas
    await db.runAsync(
      `INSERT OR IGNORE INTO accounts (id, name, type, balance, color, icon, is_favorite, is_active, display_order, created_at)
       VALUES
         ('acc-main', 'Conta Corrente', 'checking', 0, '#10B981', 'account-balance', 1, 1, 0, ?),
         ('acc-reserva', 'Reserva / Poupança', 'investment', 0, '#8B5CF6', 'savings', 0, 1, 1, ?),
         ('acc-voucher', 'Vale Alimentação / Refeição', 'voucher', 0, '#F59E0B', 'restaurant', 0, 1, 2, ?),
         ('acc-cash', 'Dinheiro', 'cash', 0, '#84CC16', 'payments', 0, 1, 3, ?)`,
      [now, now, now, now]
    );
    // Vínculos padrão das formas de pagamento e cartões com as contas recém-criadas
    await db.execAsync(`
      UPDATE payment_methods SET account_id = 'acc-main'
        WHERE id IN ('pm-1', 'pm-3', 'pm-pix', 'pm-debit') AND account_id IS NULL;
      UPDATE payment_methods SET account_id = 'acc-cash'
        WHERE id IN ('pm-4', 'pm-money') AND account_id IS NULL;
      UPDATE payment_methods SET account_id = 'acc-voucher'
        WHERE id IN ('pm-voucher', 'pm-va') AND account_id IS NULL;
      UPDATE credit_cards SET account_id = 'acc-main' WHERE account_id IS NULL;
    `);
  }
}
