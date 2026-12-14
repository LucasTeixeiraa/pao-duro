import { useCallback, useEffect, useRef, useState } from 'react';
import { useFinancial } from '../context/FinancialContext';
import { Transaction, TransactionClassification } from '../types';
import { getMonthRange } from '../utils/formatters';

const PAGE_SIZE = 50;

export interface StatementFilters {
  /** "YYYY-MM" para um mês; undefined para todo o período */
  monthKey?: string;
  search?: string;
  categoryId?: string;
  accountId?: string;
  /** Só despesas divididas com o casal */
  onlyShared?: boolean;
  classification?: TransactionClassification;
}

interface LoadedPage {
  /** Filtros a que estes itens pertencem */
  key: string;
  items: Transaction[];
  totalCount: number;
  /** Somas de todo o filtro (não só do que já foi carregado) */
  incomeTotal: number;
  expenseTotal: number;
  error: string | null;
}

const EMPTY: Transaction[] = [];

/**
 * Lista paginada do Extrato. Recarrega do zero quando os filtros mudam e, em
 * silêncio, quando algum lançamento é criado/editado/excluído (transactionsVersion),
 * mantendo a quantidade já carregada (a posição da lista não se perde).
 */
export function useStatementList(filters: StatementFilters) {
  const { fetchPaginatedTransactions, transactionsVersion } = useFinancial();
  const { monthKey, search, categoryId, accountId, onlyShared, classification } = filters;
  const queryKey = `${monthKey ?? ''}|${search ?? ''}|${categoryId ?? ''}|${accountId ?? ''}|${onlyShared ? 1 : 0}|${classification ?? ''}`;

  const [page, setPage] = useState<LoadedPage>({
    key: '',
    items: EMPTY,
    totalCount: 0,
    incomeTotal: 0,
    expenseTotal: 0,
    error: null,
  });
  // O que está na tela agora: numa recarga silenciosa (após editar) relê a mesma
  // quantidade de itens, para a lista não voltar ao topo
  const loadedRef = useRef({ key: '', count: 0 });
  useEffect(() => {
    loadedRef.current = { key: page.key, count: page.items.length };
  }, [page]);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const hasMoreRef = useRef(true);
  const lockRef = useRef(false);
  // Descarta respostas de consultas antigas quando o filtro muda no meio do caminho
  const requestRef = useRef(0);

  const fetchPage = useCallback(
    (offset: number, limit: number = PAGE_SIZE) => {
      const range = monthKey ? getMonthRange(monthKey) : undefined;
      return fetchPaginatedTransactions({
        startDate: range?.startDate,
        endDate: range?.endDate,
        searchQuery: search || undefined,
        categoryId,
        accountId,
        onlyShared: onlyShared || undefined,
        classification,
        limit,
        offset,
      });
    },
    [fetchPaginatedTransactions, monthKey, search, categoryId, accountId, onlyShared, classification]
  );

  // Sem async/await aqui: o estado só muda nos callbacks da consulta, nunca no corpo do efeito
  const reload = useCallback((): Promise<void> => {
    const requestId = ++requestRef.current;
    const isCurrent = () => requestId === requestRef.current;
    const sameFilter = loadedRef.current.key === queryKey;
    const limit = sameFilter ? Math.max(PAGE_SIZE, loadedRef.current.count) : PAGE_SIZE;
    return fetchPage(0, limit)
      .then((result) => {
        if (!isCurrent()) return;
        const rows = result.items ?? [];
        hasMoreRef.current = rows.length === limit;
        setPage({
          key: queryKey,
          items: rows,
          totalCount: result.totalCount ?? rows.length,
          incomeTotal: result.incomeTotal ?? 0,
          expenseTotal: result.expenseTotal ?? 0,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (!isCurrent()) return;
        hasMoreRef.current = false;
        setPage({
          key: queryKey,
          items: EMPTY,
          totalCount: 0,
          incomeTotal: 0,
          expenseTotal: 0,
          error: err instanceof Error ? err.message : 'Erro ao carregar o extrato.',
        });
      })
      .finally(() => {
        if (!isCurrent()) return;
        lockRef.current = false;
        setIsLoadingMore(false);
      });
  }, [fetchPage, queryKey]);

  useEffect(() => {
    void reload();
  }, [reload, transactionsVersion]);

  // Primeira carga mostra estado vazio de carregamento; trocas de mês/filtro mantêm os itens
  // anteriores na tela até a nova consulta responder (evita piscar tela vazia)
  const isInitialLoading = page.key === '';
  const isUpdating = page.key !== '' && page.key !== queryKey;
  const loadedCount = page.items.length;

  const loadMore = useCallback(async () => {
    if (isInitialLoading || isUpdating || lockRef.current || !hasMoreRef.current) return;
    lockRef.current = true;
    setIsLoadingMore(true);
    const requestId = requestRef.current;
    try {
      const result = await fetchPage(loadedCount);
      if (requestId !== requestRef.current) return;
      const rows = result.items ?? [];
      hasMoreRef.current = rows.length === PAGE_SIZE;
      setPage((prev) =>
        prev.key === queryKey
          ? { ...prev, items: [...prev.items, ...rows], totalCount: result.totalCount ?? prev.totalCount }
          : prev
      );
    } catch {
      // Falha ao paginar: para de pedir mais; puxar para atualizar tenta de novo
      hasMoreRef.current = false;
    } finally {
      if (requestId === requestRef.current) {
        lockRef.current = false;
        setIsLoadingMore(false);
      }
    }
  }, [isInitialLoading, isUpdating, fetchPage, loadedCount, queryKey]);

  return {
    items: page.items,
    totalCount: page.totalCount,
    incomeTotal: page.incomeTotal,
    expenseTotal: page.expenseTotal,
    isInitialLoading,
    isUpdating,
    isLoadingMore,
    error: isUpdating ? null : page.error,
    loadMore,
    reload,
  };
}
