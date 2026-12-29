import { useCallback, useEffect, useMemo, useState } from 'react';
import { isWeb } from '../constants/platform';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { AppSettingsRepository, SETTING_KEYS } from '../db/repositories';
import {
  applyChecklistMark,
  canRevertClosure,
  computeMonthClosePreview,
  MonthCloseChecklist,
  monthCloseChecklistKey,
  MonthCloseStepId,
  parseMonthCloseChecklist,
  resolveCloseDate,
} from '../domain/closures';
import { GoogleDriveService } from '../services/googleDriveService';
import { Transaction } from '../types';
import { getCardInvoiceState } from '../utils/billing';
import { getLaunchedFixedDates, getPendingDueDates } from '../utils/recurrence';
import { useMonthCloseDay } from './useMonthCloseDay';

const pad = (n: number) => String(n).padStart(2, '0');

export const lastDayOfMonthKey = (monthKey: string): string => {
  const [y, m] = monthKey.split('-').map(Number);
  return `${monthKey}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`;
};

/** Dia local ('YYYY-MM-DD') de um instante ISO. */
const localDay = (iso: string | null): string | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export interface MonthPendingFixed {
  id: string;
  fixedExpenseId: string;
  title: string;
  dueDate: string;
}

/**
 * Dados do fechamento guiado de um mês: resultado, pendências que alimentam o
 * checklist (contas fixas, faturas, casal, backup), checklist marcado à mão,
 * fechamento já feito e as ações de confirmar e desfazer.
 */
export function useMonthClose(monthKey: string) {
  const { db } = useDatabase();
  const {
    closures,
    fixedExpenses,
    creditCards,
    transactions,
    invoicePayments,
    isSharedAccountActive,
    fetchPaginatedTransactions,
    confirmMonthClose,
    revertClosure,
  } = useFinancial();
  const [setting] = useMonthCloseDay();
  const [loaded, setLoaded] = useState<{ key: string; items: Transaction[] } | null>(null);
  // Falha na leitura do mês: mostrada como erro, nunca como um mês vazio
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [backup, setBackup] = useState<{ connected: boolean; lastDay: string | null }>({
    connected: false,
    lastDay: null,
  });
  // Checklist marcado à mão, por mês; salvo em app_settings (month_close_AAAA-MM)
  const [checklists, setChecklists] = useState<Record<string, MonthCloseChecklist>>({});
  const [isBusy, setIsBusy] = useState(false);

  const monthStart = `${monthKey}-01`;
  const monthEnd = lastDayOfMonthKey(monthKey);
  const closeDate = resolveCloseDate(setting, monthKey);

  // Lançamentos do mês inteiro (a lista do contexto pode não ter todos); relê após mudanças
  useEffect(() => {
    let cancelled = false;
    void fetchPaginatedTransactions({ startDate: monthStart, endDate: monthEnd, limit: 5000 })
      .then((res) => {
        if (cancelled) return;
        setLoadError(null);
        setLoaded({ key: monthKey, items: res.items });
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn('[Fechamento] Falha ao ler os lançamentos do mês', err);
        setLoadError(monthKey);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchPaginatedTransactions, monthKey, monthStart, monthEnd, transactions, reloadTick]);

  const retryLoad = useCallback(() => {
    setLoadError(null);
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!db) return;
    let cancelled = false;
    // Na web o backup é só em arquivo, e o passo vale sempre
    const read = isWeb
      ? AppSettingsRepository.get(db, SETTING_KEYS.lastFileBackupDate).then((date) => ({
          connected: true,
          lastDay: localDay(date),
        }))
      : GoogleDriveService.getCloudBackupMetadata(db).then((meta) => ({
          connected: !!meta.connectedEmail,
          lastDay: localDay(meta.lastBackupDate),
        }));
    void read
      .then((next) => {
        if (!cancelled) setBackup(next);
      })
      .catch((err) => console.warn('[Fechamento] Falha ao ler o estado do backup', err));
    return () => {
      cancelled = true;
    };
  }, [db]);

  useEffect(() => {
    if (!db) return;
    let cancelled = false;
    void AppSettingsRepository.get(db, monthCloseChecklistKey(monthKey))
      .then((raw) => {
        if (cancelled) return;
        // Uma marcação feita antes da leitura terminar prevalece
        setChecklists((prev) => (prev[monthKey] ? prev : { ...prev, [monthKey]: parseMonthCloseChecklist(raw) }));
      })
      .catch((err) => console.warn('[Fechamento] Falha ao ler o checklist do mês', err));
    return () => {
      cancelled = true;
    };
  }, [db, monthKey]);

  const monthTx = useMemo(() => (loaded?.key === monthKey ? loaded.items : null), [loaded, monthKey]);

  const pendingFixed: MonthPendingFixed[] = useMemo(() => {
    if (!monthTx) return [];
    const launched = getLaunchedFixedDates([...monthTx, ...transactions]);
    return fixedExpenses.flatMap((fe) =>
      getPendingDueDates(fe, monthStart, monthEnd, launched).map((dueDate) => ({
        id: `${fe.id}-${dueDate}`,
        fixedExpenseId: fe.id,
        title: fe.title,
        dueDate,
      }))
    );
  }, [monthTx, transactions, fixedExpenses, monthStart, monthEnd]);

  // Faturas com vencimento até o fim do mês ainda não quitadas
  const invoicesToPay = useMemo(() => {
    const activeCards = creditCards.filter((c) => c.isActive);
    return activeCards.flatMap((card, index) => {
      const state = getCardInvoiceState(card, transactions, invoicePayments, index === 0);
      return [state.closed, state.open]
        .filter((info) => !!info && info.remaining > 0 && info.cycle.dueDate <= monthEnd)
        .map((info) => ({ id: info!.id, title: `Fatura ${card.name}`, amount: info!.remaining }));
    });
  }, [creditCards, transactions, invoicePayments, monthEnd]);

  const coupleOpenItems = useMemo(
    () => (monthTx ?? []).filter((t) => t.isShared && !t.houseFunding && !t.settlementId).length,
    [monthTx]
  );

  const checklist = useMemo(() => checklists[monthKey] ?? {}, [checklists, monthKey]);

  const preview = useMemo(
    () =>
      monthTx
        ? computeMonthClosePreview({
            monthKey,
            closeDate,
            transactions: monthTx,
            pendingFixedCount: pendingFixed.length,
            invoicesToPayCount: invoicesToPay.length,
            isCoupleActive: isSharedAccountActive,
            coupleOpenItems,
            driveConnected: backup.connected,
            lastBackupDay: backup.lastDay,
            checklist,
          })
        : null,
    [
      monthTx,
      monthKey,
      closeDate,
      pendingFixed.length,
      invoicesToPay.length,
      isSharedAccountActive,
      coupleOpenItems,
      backup,
      checklist,
    ]
  );

  /** Marca um passo à mão ('done'/'skipped') ou volta para pendente (null). */
  const markStep = useCallback(
    (id: MonthCloseStepId, status: 'done' | 'skipped' | null) => {
      const next = applyChecklistMark(checklists[monthKey] ?? {}, id, status);
      setChecklists((prev) => ({ ...prev, [monthKey]: next }));
      if (db) {
        void AppSettingsRepository.set(db, monthCloseChecklistKey(monthKey), JSON.stringify(next)).catch(
          () => undefined
        );
      }
    },
    [checklists, db, monthKey]
  );

  const closedMonths = useMemo(
    () =>
      closures
        .filter((c) => c.kind === 'month_close' && c.status === 'confirmed')
        .map((c) => c.periodStart.slice(0, 7)),
    [closures]
  );

  const existing = useMemo(
    () =>
      closures.find(
        (c) => c.kind === 'month_close' && c.status === 'confirmed' && c.periodStart.slice(0, 7) === monthKey
      ) ?? null,
    [closures, monthKey]
  );
  const canRevert = !!existing && canRevertClosure(existing, closures).allowed;

  const confirm = useCallback(async () => {
    if (!preview) throw new Error('A prévia do mês ainda está carregando.');
    setIsBusy(true);
    try {
      return await confirmMonthClose({ monthKey, summary: preview.summary });
    } finally {
      setIsBusy(false);
    }
  }, [confirmMonthClose, monthKey, preview]);

  const revert = useCallback(async () => {
    if (!existing) return;
    setIsBusy(true);
    try {
      await revertClosure(existing.id);
    } finally {
      setIsBusy(false);
    }
  }, [existing, revertClosure]);

  return {
    setting,
    closeDate,
    isLoading: !monthTx && loadError !== monthKey,
    loadError: loadError === monthKey && !monthTx,
    retryLoad,
    preview,
    pendingFixed,
    invoicesToPay,
    coupleOpenItems,
    backup,
    checklist,
    markStep,
    closedMonths,
    existing,
    canRevert,
    isBusy,
    confirm,
    revert,
  };
}
