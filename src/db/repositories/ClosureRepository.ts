import { SQLiteDatabase } from 'expo-sqlite';
import {
  canRevertClosure,
  Closure,
  ClosureDivergence,
  ClosureMergePlan,
  ClosureScope,
  ClosureSnapshot,
  MonthCloseSummary,
  planClosureMerge,
  SettlementPreview,
  ClosureSyncItem,
  formatClosurePeriod,
  validateSettlement,
} from '../../domain/closures';
import { getPartnerName } from '../coupleLink';
import { backfillLegacyClosures } from '../migrations/v15_closures';
import { ensureTransferCategory, TRANSFER_CATEGORY_ID } from '../schema';
import { TransactionRepository } from './TransactionRepository';

/** O que a mescla com a outra pessoa mudou aqui (para avisar depois do sync). */
export interface ClosureMergeSummary {
  inserted: number;
  reverted: number;
  /** Espelhos desfeitos que tinham o meu lado registrado (lançamento apagado) */
  revertedWithTransfer: number;
  divergences: number;
}

interface ClosureRow {
  id: string;
  kind: string;
  scope_mode: string;
  period_start: string;
  period_end: string;
  status: string;
  item_count: number;
  my_paid: number;
  partner_paid: number;
  net_receiver: string | null;
  net_amount: number;
  transfer_transaction_id: string | null;
  account_id: string | null;
  snapshot_json: string | null;
  created_at: number;
  confirmed_at: number | null;
}

/** Chave em app_settings com os conflitos entre lotes dos dois aparelhos */
export const CLOSURE_DIVERGENCES_KEY = 'couple_closure_divergences';

const parseSnapshot = (raw: string | null): ClosureSnapshot | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ClosureSnapshot;
    return { ...parsed, itemIds: Array.isArray(parsed.itemIds) ? parsed.itemIds : [] };
  } catch {
    return null;
  }
};

const mapRow = (r: ClosureRow): Closure => ({
  id: r.id,
  kind: r.kind as Closure['kind'],
  scopeMode: r.scope_mode as Closure['scopeMode'],
  periodStart: r.period_start,
  periodEnd: r.period_end,
  status: r.status as Closure['status'],
  itemCount: r.item_count,
  myPaid: r.my_paid,
  partnerPaid: r.partner_paid,
  netReceiver: (r.net_receiver as Closure['netReceiver']) ?? null,
  netAmount: r.net_amount,
  transferTransactionId: r.transfer_transaction_id,
  accountId: r.account_id,
  snapshot: parseSnapshot(r.snapshot_json),
  createdAt: r.created_at,
  confirmedAt: r.confirmed_at,
});

const newClosureId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const pad = (n: number) => String(n).padStart(2, '0');

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const lastDayOfMonth = (monthKey: string) => {
  const [y, m] = monthKey.split('-').map(Number);
  return `${monthKey}-${pad(new Date(y, m, 0).getDate())}`;
};

const periodLabel = formatClosurePeriod;

async function insertClosure(db: SQLiteDatabase, c: Closure): Promise<void> {
  await db.runAsync(
    `INSERT INTO closures (
       id, kind, scope_mode, period_start, period_end, status, item_count, my_paid, partner_paid,
       net_receiver, net_amount, transfer_transaction_id, account_id, snapshot_json, created_at, confirmed_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      c.id, c.kind, c.scopeMode, c.periodStart, c.periodEnd, c.status, c.itemCount, c.myPaid, c.partnerPaid,
      c.netReceiver, c.netAmount, c.transferTransactionId, c.accountId,
      c.snapshot ? JSON.stringify(c.snapshot) : null, c.createdAt, c.confirmedAt,
    ]
  );
}

/** Vincula itens ao lote; devolve quantos foram vinculados (só os que ainda estavam em aberto). */
async function linkOpenItems(db: SQLiteDatabase, closureId: string, itemIds: string[]): Promise<number> {
  let changed = 0;
  // Lotes de 500 para não estourar o limite de parâmetros do SQLite
  for (let i = 0; i < itemIds.length; i += 500) {
    const chunk = itemIds.slice(i, i + 500);
    const result = await db.runAsync(
      `UPDATE transactions SET settlement_id = ?
       WHERE id IN (${chunk.map(() => '?').join(', ')})
         AND is_shared = 1 AND house_funding IS NULL AND (settlement_id IS NULL OR settlement_id = '')`,
      [closureId, ...chunk]
    );
    changed += result.changes;
  }
  return changed;
}

export const ClosureRepository = {
  async getAll(db: SQLiteDatabase): Promise<Closure[]> {
    const rows = await db.getAllAsync<ClosureRow>(
      'SELECT * FROM closures ORDER BY COALESCE(confirmed_at, created_at) ASC, id ASC'
    );
    return rows.map(mapRow);
  },

  async getById(db: SQLiteDatabase, id: string): Promise<Closure | null> {
    const row = await db.getFirstAsync<ClosureRow>('SELECT * FROM closures WHERE id = ?', [id]);
    return row ? mapRow(row) : null;
  },

  /**
   * Confirma o acerto do casal de um lote. Tudo numa transação: se algum item do
   * lote já entrou em outro acerto (ou sumiu), nada é gravado — nem o lançamento.
   */
  async confirmCoupleSettlement(
    db: SQLiteDatabase,
    input: { scope: ClosureScope; preview: SettlementPreview; accountId?: string | null; date: string; note?: string }
  ): Promise<Closure> {
    const { scope, preview } = input;
    const validation = validateSettlement({
      scope,
      preview,
      closures: await this.getAll(db),
      today: todayKey(),
      acknowledged: true,
    });
    if (validation.blocking.length > 0) {
      const reason = validation.blocking[0];
      throw new Error(
        reason === 'no_items'
          ? 'Não há gastos em comum em aberto neste período.'
          : reason === 'overlap'
            ? 'Este período cruza com um acerto já feito.'
            : 'Período inválido.'
      );
    }

    const hasNet = preview.netAmount > 0 && preview.netReceiver !== 'none';
    if (hasNet && !input.accountId) throw new Error('Informe a conta do acerto.');

    const periodStart = scope.mode === 'custom_range' ? scope.start : (preview.periodStart ?? scope.until);
    const periodEnd = scope.mode === 'custom_range' ? scope.end : scope.until;
    const id = newClosureId('closure');
    const partnerName = hasNet ? await getPartnerName(db) : '';
    if (hasNet) await ensureTransferCategory(db);
    const category = hasNet
      ? await db.getFirstAsync<{ id: string; name: string; icon: string; color: string }>(
          'SELECT id, name, icon, color FROM categories WHERE id = ?',
          [TRANSFER_CATEGORY_ID]
        )
      : null;
    if (hasNet && !category) throw new Error('Categoria de transferência não encontrada.');

    const holder: { closure: Closure | null } = { closure: null };
    await db.withTransactionAsync(async () => {
      const linked = await linkOpenItems(db, id, preview.itemIds);
      if (linked !== preview.itemIds.length) {
        throw new Error('Os gastos em aberto mudaram desde o cálculo. Revise o acerto e confirme de novo.');
      }

      let transferId: string | null = null;
      if (hasNet && category) {
        const received = preview.netReceiver === 'me';
        const label = periodLabel(periodStart, periodEnd);
        const tx = await TransactionRepository.insertWithinTransaction(
          db,
          {
            title: received
              ? `Acerto do casal (${label}) — recebido de ${partnerName}`
              : `Acerto do casal (${label}) — pago para ${partnerName}`,
            description: input.note || `Acerto de gastos em comum de ${label}`,
            amount: preview.netAmount,
            date: input.date,
            classification: 'transferencia_interna',
            transferType: 'bank_to_bank',
            categoryId: category.id,
            categoryName: category.name,
            categoryIcon: category.icon,
            categoryColor: category.color,
            subcategory: 'Casal',
            accountId: received ? undefined : input.accountId!,
            destinationAccountId: received ? input.accountId! : undefined,
            isShared: false,
          },
          { coupleSettlement: true }
        );
        transferId = tx.id;
      }

      const now = Date.now();
      const closure: Closure = {
        id,
        kind: 'couple_settlement',
        scopeMode: scope.mode,
        periodStart,
        periodEnd,
        status: 'confirmed',
        itemCount: preview.itemCount,
        myPaid: preview.myPaid,
        partnerPaid: preview.partnerPaid,
        netReceiver: preview.netReceiver,
        netAmount: preview.netAmount,
        transferTransactionId: transferId,
        accountId: hasNet ? input.accountId ?? null : null,
        snapshot: { version: 1, origin: 'me', itemIds: [...preview.itemIds], weightsByMonth: preview.weightsByMonth },
        createdAt: now,
        confirmedAt: now,
      };
      await insertClosure(db, closure);
      holder.closure = closure;
    });
    return holder.closure!;
  },

  /** Fechamento guiado do mês: marca os lançamentos do mês (edição só avisa). */
  async confirmMonthClose(
    db: SQLiteDatabase,
    input: { monthKey: string; summary: MonthCloseSummary }
  ): Promise<Closure> {
    const periodStart = `${input.monthKey}-01`;
    const periodEnd = lastDayOfMonth(input.monthKey);
    const id = newClosureId('month-close');
    const holder: { closure: Closure | null } = { closure: null };

    await db.withTransactionAsync(async () => {
      const overlap = await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM closures
         WHERE kind = 'month_close' AND status = 'confirmed' AND period_start <= ? AND period_end >= ?`,
        [periodEnd, periodStart]
      );
      if (overlap) throw new Error('Este mês já foi fechado. Desfaça o fechamento para fechar de novo.');

      const result = await db.runAsync(
        `UPDATE transactions SET closure_id = ?
         WHERE substr(date, 1, 10) BETWEEN ? AND ? AND closure_id IS NULL`,
        [id, periodStart, periodEnd]
      );
      const now = Date.now();
      const closure: Closure = {
        id,
        kind: 'month_close',
        scopeMode: 'custom_range',
        periodStart,
        periodEnd,
        status: 'confirmed',
        itemCount: result.changes,
        myPaid: 0,
        partnerPaid: 0,
        netReceiver: null,
        netAmount: 0,
        transferTransactionId: null,
        accountId: null,
        // Os itens ficam em transactions.closure_id; o snapshot guarda só o resumo
        snapshot: { version: 1, origin: 'me', itemIds: [], monthClose: input.summary },
        createdAt: now,
        confirmedAt: now,
      };
      await insertClosure(db, closure);
      holder.closure = closure;
    });
    return holder.closure!;
  },

  /**
   * "Registrar meu lado": lança aqui a transferência de um acerto confirmado no
   * aparelho da outra pessoa. Grava o vínculo no lote, então não duplica.
   */
  async registerMySide(
    db: SQLiteDatabase,
    closureId: string,
    input: { accountId: string; date: string }
  ): Promise<Closure> {
    const closure = await this.getById(db, closureId);
    if (!closure || closure.kind !== 'couple_settlement') throw new Error('Acerto não encontrado.');
    if (closure.snapshot?.origin !== 'partner') {
      throw new Error('Só acertos feitos no aparelho da outra pessoa precisam ser registrados aqui.');
    }
    if (closure.status !== 'confirmed') throw new Error('Este acerto foi desfeito pela outra pessoa.');
    if (closure.transferTransactionId) throw new Error('O seu lado deste acerto já foi registrado.');
    if (!(closure.netAmount > 0) || (closure.netReceiver !== 'me' && closure.netReceiver !== 'partner')) {
      throw new Error('Este acerto não tem valor a transferir.');
    }
    if (!input.accountId) throw new Error('Informe a conta do acerto.');

    const partnerName = await getPartnerName(db);
    await ensureTransferCategory(db);
    const category = await db.getFirstAsync<{ id: string; name: string; icon: string; color: string }>(
      'SELECT id, name, icon, color FROM categories WHERE id = ?',
      [TRANSFER_CATEGORY_ID]
    );
    if (!category) throw new Error('Categoria de transferência não encontrada.');

    const received = closure.netReceiver === 'me';
    const label = periodLabel(closure.periodStart, closure.periodEnd);
    await db.withTransactionAsync(async () => {
      // Confere de novo dentro da transação (dois toques seguidos não duplicam)
      const fresh = await db.getFirstAsync<{ transfer_transaction_id: string | null; status: string }>(
        'SELECT transfer_transaction_id, status FROM closures WHERE id = ?',
        [closureId]
      );
      if (fresh?.transfer_transaction_id) throw new Error('O seu lado deste acerto já foi registrado.');
      if (fresh?.status !== 'confirmed') throw new Error('Este acerto foi desfeito pela outra pessoa.');

      const tx = await TransactionRepository.insertWithinTransaction(
        db,
        {
          title: received
            ? `Acerto do casal (${label}) — recebido de ${partnerName}`
            : `Acerto do casal (${label}) — pago para ${partnerName}`,
          description: `Meu lado do acerto confirmado por ${partnerName}`,
          amount: closure.netAmount,
          date: input.date,
          classification: 'transferencia_interna',
          transferType: 'bank_to_bank',
          categoryId: category.id,
          categoryName: category.name,
          categoryIcon: category.icon,
          categoryColor: category.color,
          subcategory: 'Casal',
          accountId: received ? undefined : input.accountId,
          destinationAccountId: received ? input.accountId : undefined,
          isShared: false,
        },
        { coupleSettlement: true }
      );
      await db.runAsync('UPDATE closures SET transfer_transaction_id = ?, account_id = ? WHERE id = ?', [
        tx.id,
        input.accountId,
        closureId,
      ]);
    });
    return (await this.getById(db, closureId))!;
  },

  /** Desfaz só o registro local de um acerto da outra pessoa (o acerto continua valendo). */
  async unregisterMySide(db: SQLiteDatabase, closureId: string): Promise<void> {
    const closure = await this.getById(db, closureId);
    if (!closure || closure.snapshot?.origin !== 'partner') throw new Error('Acerto não encontrado.');
    if (!closure.transferTransactionId) return;
    const transferId = closure.transferTransactionId;
    await db.withTransactionAsync(async () => {
      // Solta o vínculo antes: a exclusão do lançamento do acerto é travada enquanto ele existe
      await db.runAsync('UPDATE closures SET transfer_transaction_id = NULL, account_id = NULL WHERE id = ?', [
        closureId,
      ]);
      const exists = await db.getFirstAsync<{ id: string }>('SELECT id FROM transactions WHERE id = ?', [transferId]);
      if (exists) await TransactionRepository.deleteWithinTransaction(db, transferId);
    });
  },

  /** Desfaz um lote: só o mais recente de cada tipo e só no aparelho que o confirmou. */
  async revert(db: SQLiteDatabase, id: string): Promise<void> {
    const closure = await this.getById(db, id);
    if (!closure) throw new Error('Lote não encontrado.');
    const check = canRevertClosure(closure, await this.getAll(db));
    if (!check.allowed) {
      throw new Error(
        check.reason === 'not_latest'
          ? 'Só o lote mais recente pode ser desfeito. Desfaça os mais novos antes.'
          : check.reason === 'partner_origin'
            ? 'Este acerto foi feito no aparelho da outra pessoa; só lá ele pode ser desfeito.'
            : 'Este lote já foi desfeito.'
      );
    }
    await db.withTransactionAsync(async () => {
      await this.revertWithinTransaction(db, closure);
    });
  },

  /** Sem checagem de regra nem transação própria (uso interno, sync e legado). */
  async revertWithinTransaction(db: SQLiteDatabase, closure: Closure): Promise<void> {
    if (closure.kind === 'month_close') {
      await db.runAsync('UPDATE transactions SET closure_id = NULL WHERE closure_id = ?', [closure.id]);
    } else {
      // Desvincula antes de apagar o lançamento do acerto (a trava olha settlement_id)
      await db.runAsync('UPDATE transactions SET settlement_id = NULL WHERE settlement_id = ?', [closure.id]);
      if (closure.transferTransactionId) {
        const exists = await db.getFirstAsync<{ id: string }>('SELECT id FROM transactions WHERE id = ?', [
          closure.transferTransactionId,
        ]);
        if (exists) await TransactionRepository.deleteWithinTransaction(db, closure.transferTransactionId);
      }
      if (closure.scopeMode === 'legacy_month') {
        await db.runAsync(
          `UPDATE couple_settlements
           SET status = 'open', settlement_transaction_id = NULL, settled_at = NULL, updated_at = ?
           WHERE id = ?`,
          [Date.now(), closure.id]
        );
      }
    }
    await db.runAsync("UPDATE closures SET status = 'reverted' WHERE id = ?", [closure.id]);
  },

  /** Acerto mensal antigo (settleMonth) → lote legacy_month com o mesmo id. */
  async syncLegacyWithinTransaction(db: SQLiteDatabase, settlementId: string): Promise<void> {
    await db.runAsync("DELETE FROM closures WHERE id = ? AND status = 'reverted'", [settlementId]);
    await backfillLegacyClosures(db, settlementId);
  },

  /** reopenMonth (legado): o lote espelho passa a desfeito. */
  async markLegacyRevertedWithinTransaction(db: SQLiteDatabase, settlementId: string): Promise<void> {
    await db.runAsync("UPDATE closures SET status = 'reverted' WHERE id = ?", [settlementId]);
  },

  async getDivergences(db: SQLiteDatabase): Promise<ClosureDivergence[]> {
    const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [
      CLOSURE_DIVERGENCES_KEY,
    ]);
    if (!row?.value) return [];
    try {
      const parsed = JSON.parse(row.value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  /** Aplica o plano de mescla dos acertos da outra pessoa. Use dentro de `withTransactionAsync`. */
  async applyMergePlanWithinTransaction(db: SQLiteDatabase, plan: ClosureMergePlan): Promise<ClosureMergeSummary> {
    const summary: ClosureMergeSummary = {
      inserted: plan.insert.length,
      reverted: 0,
      revertedWithTransfer: 0,
      divergences: plan.divergences.length,
    };
    for (const mirror of plan.insert) {
      await insertClosure(db, mirror);
      await linkOpenItems(db, mirror.id, mirror.snapshot?.itemIds ?? []);
    }
    for (const id of plan.revert) {
      const closure = await this.getById(db, id);
      if (!closure) continue;
      // O lado registrado aqui sai junto (revertWithinTransaction apaga o lançamento)
      if (closure.transferTransactionId) summary.revertedWithTransfer += 1;
      await this.revertWithinTransaction(db, closure);
      summary.reverted += 1;
    }
    // Recalculado a cada sincronização: some quando quem perdeu desfaz o próprio lote
    await db.runAsync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [
      CLOSURE_DIVERGENCES_KEY,
      JSON.stringify(plan.divergences),
    ]);
    return summary;
  },

  /** Mescla os acertos recebidos no payload E2EE. Use dentro de `withTransactionAsync`. */
  async mergeFromPartnerWithinTransaction(
    db: SQLiteDatabase,
    remote: ClosureSyncItem[]
  ): Promise<ClosureMergeSummary> {
    const plan = planClosureMerge(await this.getAll(db), remote);
    return this.applyMergePlanWithinTransaction(db, plan);
  },
};
