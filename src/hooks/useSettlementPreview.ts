import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useFinancial } from '../context/FinancialContext';
import {
  canRevertClosure,
  ClosureScope,
  computeSettlementPreview,
  monthOf,
  selectOpenItems,
  SharedItem,
  validateSettlement,
} from '../domain/closures';
import { Transaction } from '../types';
import { fromCents, toCents } from '../utils/currencyMath';
import { getTodayDateString } from '../utils/formatters';

export type SettlementScopeMode = ClosureScope['mode'];

export interface SettlementMonthGroup {
  monthKey: string;
  /** Minha parte (%) usada no mês */
  myWeightPct: number;
  items: Transaction[];
  total: number;
}

const toSharedItem = (tx: Transaction): SharedItem => ({
  id: tx.id,
  date: tx.date,
  amount: tx.amount,
  paidBy: tx.paidBy === 'partner' ? 'partner' : 'me',
  isShared: !!tx.isShared,
  settlementId: tx.settlementId ?? null,
  customMyWeightPct: tx.customMyWeightPct ?? null,
});

/**
 * Estado da aba "Cálculo do ajuste": escopo, itens em aberto agrupados por mês,
 * prévia do acerto, validação (com ciência de saldo insuficiente) e confirmação.
 */
export function useSettlementPreview() {
  const {
    accounts,
    closures,
    getOpenSharedTransactions,
    getSplitDefaults,
    confirmCoupleClosure,
  } = useFinancial();

  const [today, setToday] = useState(getTodayDateString);
  const todayRef = useRef(today);
  const [mode, setMode] = useState<SettlementScopeMode>('open_until');
  const [until, setUntil] = useState(today);
  const [rangeStart, setRangeStart] = useState(`${today.slice(0, 7)}-01`);
  const [rangeEnd, setRangeEnd] = useState(today);
  const [chosenAccountId, setAccountId] = useState<string | null>(null);
  // Ciência do saldo insuficiente: vale só para o cálculo e a conta em que foi dada
  const [ackFor, setAckFor] = useState<string | null>(null);
  const [openTx, setOpenTx] = useState<Transaction[]>([]);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isConfirming, setIsConfirming] = useState(false);

  // Virada do dia com a tela aberta ou o app em segundo plano: atualiza "hoje" e as
  // datas que acompanhavam o dia (as escolhidas à mão ficam como estão)
  const refreshToday = useCallback(() => {
    const now = getTodayDateString();
    const prev = todayRef.current;
    if (now === prev) return;
    todayRef.current = now;
    setToday(now);
    setUntil((u) => (u === prev ? now : u));
    setRangeEnd((e) => (e === prev ? now : e));
  }, []);

  useFocusEffect(refreshToday);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshToday();
    });
    return () => sub.remove();
  }, [refreshToday]);

  // Guarda de requisição: uma resposta antiga nunca sobrescreve uma mais nova
  const reloadRequestId = useRef(0);

  // Recarrega quando os lotes mudam (confirmar, desfazer, sincronizar)
  const reload = useCallback(async () => {
    const requestId = ++reloadRequestId.current;
    try {
      const list = await getOpenSharedTransactions();
      const months = Array.from(new Set(list.map((t) => monthOf(t.date))));
      const entries = await Promise.all(
        months.map(async (m) => [m, (await getSplitDefaults(m)).myWeightPct] as const)
      );
      if (requestId !== reloadRequestId.current) return;
      setOpenTx(list);
      setWeights(Object.fromEntries(entries));
    } finally {
      if (requestId === reloadRequestId.current) setIsLoading(false);
    }
  }, [getOpenSharedTransactions, getSplitDefaults]);

  useEffect(() => {
    void reload();
  }, [reload, closures]);

  const activeAccounts = useMemo(() => accounts.filter((a) => a.isActive), [accounts]);
  // Sem escolha válida: conta favorita, senão a primeira
  const accountId =
    chosenAccountId && activeAccounts.some((a) => a.id === chosenAccountId)
      ? chosenAccountId
      : ((activeAccounts.find((a) => a.isFavorite) ?? activeAccounts[0])?.id ?? null);

  const scope: ClosureScope = useMemo(
    () =>
      mode === 'open_until'
        ? { mode: 'open_until', until }
        : { mode: 'custom_range', start: rangeStart, end: rangeEnd },
    [mode, until, rangeStart, rangeEnd]
  );

  const selected = useMemo(() => {
    const ids = new Set(selectOpenItems(openTx.map(toSharedItem), scope).map((i) => i.id));
    return openTx.filter((t) => ids.has(t.id));
  }, [openTx, scope]);

  const preview = useMemo(
    () => computeSettlementPreview(selected.map(toSharedItem), weights),
    [selected, weights]
  );

  const groups: SettlementMonthGroup[] = useMemo(() => {
    const byMonth = new Map<string, Transaction[]>();
    for (const tx of selected) {
      const key = monthOf(tx.date);
      byMonth.set(key, [...(byMonth.get(key) ?? []), tx]);
    }
    return Array.from(byMonth.entries()).map(([monthKey, items]) => ({
      monthKey,
      myWeightPct: weights[monthKey] ?? 50,
      items,
      // Soma em centavos: somar reais em ponto flutuante acumula erro
      total: fromCents(items.reduce((sum, t) => sum + toCents(t.amount), 0)),
    }));
  }, [selected, weights]);

  const account = activeAccounts.find((a) => a.id === accountId) ?? null;
  const hasNet = preview.netAmount > 0 && preview.netReceiver !== 'none';
  const ackKey = `${preview.netAmount}|${preview.netReceiver}|${accountId ?? ''}`;
  const acknowledged = ackFor === ackKey;
  const setAcknowledged = useCallback((value: boolean) => setAckFor(value ? ackKey : null), [ackKey]);

  const validation = useMemo(
    () =>
      validateSettlement({
        scope,
        preview,
        closures,
        today,
        accountBalance: account ? account.balance : null,
        acknowledged,
      }),
    [scope, preview, closures, today, account, acknowledged]
  );

  const coupleClosures = useMemo(
    () =>
      closures
        .filter((c) => c.kind === 'couple_settlement')
        .slice()
        .reverse(),
    [closures]
  );
  const revertableId = useMemo(
    () => coupleClosures.find((c) => canRevertClosure(c, closures).allowed)?.id ?? null,
    [coupleClosures, closures]
  );

  const canConfirm = validation.canConfirm && (!hasNet || !!accountId) && !isConfirming;

  const confirm = useCallback(async () => {
    setIsConfirming(true);
    try {
      return await confirmCoupleClosure({
        scope,
        preview,
        accountId: hasNet ? accountId ?? undefined : undefined,
        date: today,
      });
    } finally {
      setIsConfirming(false);
    }
  }, [confirmCoupleClosure, scope, preview, hasNet, accountId, today]);

  return {
    today,
    mode,
    setMode,
    until,
    setUntil,
    rangeStart,
    setRangeStart,
    rangeEnd,
    setRangeEnd,
    accountId,
    setAccountId,
    account,
    activeAccounts,
    acknowledged,
    setAcknowledged,
    isLoading,
    isConfirming,
    openCount: openTx.length,
    groups,
    preview,
    hasNet,
    validation,
    canConfirm,
    confirm,
    reload,
    coupleClosures,
    revertableId,
  };
}
