import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { MonthSelector } from '../../components/MonthSelector';
import { RepeatUndoToast } from '../../components/RepeatUndoToast';
import { ScreenContainer } from '../../components/ScreenContainer';
import { DayHeader } from '../../components/statement/DayHeader';
import {
  StatementFilters,
  StatementTypeFilter,
} from '../../components/statement/StatementFilters';
import { TransactionActionModals } from '../../components/TransactionActionModals';
import { TransactionItem } from '../../components/TransactionItem';
import { Card, Chip, EmptyState, MoneyText, ScreenHeader } from '../../components/ui';
import { useFinancial } from '../../context/FinancialContext';
import { useStatementList } from '../../hooks/useStatementList';
import { useTabBarClearance } from '../../hooks/useTabBarClearance';
import { useTransactionActions } from '../../hooks/useTransactionActions';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Transaction } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';

export default function StatementScreen() {
  const {
    categories,
    activeAccounts,
    selectedMonth,
    setSelectedMonth,
    isPrivacyMode,
    reloadAllData,
    isSharedAccountActive,
  } = useFinancial();
  const actions = useTransactionActions();
  const tabBarClearance = useTabBarClearance();

  // ─── Filtros ────────────────────────────────────────────────────────────────
  const [filterByMonth, setFilterByMonth] = useState(true);
  const [typeFilter, setTypeFilter] = useState<StatementTypeFilter>('todas');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [onlyShared, setOnlyShared] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Espera o usuário parar de digitar antes de consultar o banco
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const visibleCategories = useMemo(() => {
    if (
      typeFilter === 'transferencia_interna' ||
      typeFilter === 'ajuste_saldo' ||
      typeFilter === 'pagamento_fatura'
    ) {
      return [];
    }
    if (typeFilter === 'todas') return categories;
    return categories.filter((c) => c.classification === typeFilter);
  }, [categories, typeFilter]);

  const handleChangeType = useCallback((type: StatementTypeFilter) => {
    setTypeFilter(type);
    setCategoryId(null); // as categorias mudam conforme o tipo
  }, []);

  const hasActiveFilters =
    search !== '' ||
    categoryId !== null ||
    accountId !== null ||
    onlyShared ||
    typeFilter !== 'todas';
  const clearFilters = useCallback(() => {
    setSearch('');
    setCategoryId(null);
    setAccountId(null);
    setOnlyShared(false);
    setTypeFilter('todas');
  }, []);

  // ─── Dados ──────────────────────────────────────────────────────────────────
  const {
    items,
    totalCount,
    incomeTotal,
    expenseTotal,
    isInitialLoading,
    isUpdating,
    isLoadingMore,
    error,
    loadMore,
    reload,
  } = useStatementList({
    monthKey: filterByMonth ? selectedMonth : undefined,
    search: debouncedSearch,
    categoryId: categoryId ?? undefined,
    accountId: accountId ?? undefined,
    onlyShared: isSharedAccountActive && onlyShared,
    classification: typeFilter === 'todas' ? undefined : typeFilter,
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await reloadAllData();
      await reload();
    } finally {
      setRefreshing(false);
    }
  }, [reloadAllData, reload]);

  // Entradas menos saídas de todo o filtro (somado no banco; transferências e ajustes não contam)
  const netAmount = fromCents(toCents(incomeTotal) - toCents(expenseTotal));
  const allLoaded = items.length >= totalCount;

  // ─── Lista ──────────────────────────────────────────────────────────────────
  // Troca de mês/filtro: mantém os itens anteriores esmaecidos (crossfade de ~150 ms)
  // até a nova página chegar, em vez de piscar a tela vazia com spinner.
  // O esmaecimento é um véu da cor do fundo POR CIMA do item: baixar a opacidade do
  // próprio item deixaria vazar as ações de swipe que ficam por baixo dele.
  const veilOpacity = useSharedValue(0);
  useEffect(() => {
    veilOpacity.value = withTiming(isUpdating ? 0.55 : 0, { duration: 150 });
  }, [isUpdating, veilOpacity]);
  const veilStyle = useAnimatedStyle(() => ({ opacity: veilOpacity.value }));

  const renderItem = useCallback(
    ({ item, index }: { item: Transaction; index: number }) => {
      const day = item.date.slice(0, 10);
      const showHeader = index === 0 || items[index - 1]?.date.slice(0, 10) !== day;
      return (
        <View>
          {showHeader ? <DayHeader date={item.date} /> : null}
          <TransactionItem transaction={item} timeOnly {...actions.itemHandlers} />
          <Animated.View pointerEvents="none" style={[styles.veil, veilStyle]} />
        </View>
      );
    },
    [items, actions.itemHandlers, veilStyle]
  );

  const header = (
    <View style={styles.header}>
      <ScreenHeader
        title="Extrato"
        subtitle={filterByMonth ? 'Lançamentos do mês' : 'Todos os lançamentos'}
        style={styles.screenHeader}
        right={
          <Chip
            label={filterByMonth ? 'Por mês' : 'Tudo'}
            icon={filterByMonth ? 'calendar-outline' : 'infinite-outline'}
            selected={!filterByMonth}
            color={colors.secondary}
            onPress={() => setFilterByMonth((prev) => !prev)}
          />
        }
      />

      {filterByMonth ? (
        <MonthSelector currentMonthKey={selectedMonth} onMonthChange={setSelectedMonth} />
      ) : null}

      <StatementFilters
        search={search}
        onChangeSearch={setSearch}
        typeFilter={typeFilter}
        onChangeType={handleChangeType}
        categories={visibleCategories}
        categoryId={categoryId}
        onChangeCategory={setCategoryId}
        accounts={activeAccounts}
        accountId={accountId}
        onChangeAccount={setAccountId}
        showSharedFilter={isSharedAccountActive}
        onlyShared={onlyShared}
        onChangeOnlyShared={setOnlyShared}
      />

      {!isInitialLoading && !error && totalCount > 0 ? (
        <Card variant="default" style={styles.summary}>
          <View style={styles.summaryLeft}>
            <View>
              <Text style={styles.summaryLabel}>
                {totalCount} {totalCount === 1 ? 'lançamento' : 'lançamentos'}
              </Text>
              {!allLoaded ? (
                <Text style={styles.summaryHint}>{items.length} carregados</Text>
              ) : null}
            </View>
            {isUpdating ? (
              <ActivityIndicator size="small" color={colors.primaryLight} />
            ) : null}
          </View>
          <View style={styles.summaryRight}>
            <Text style={styles.summaryLabel}>
              Entradas − saídas
            </Text>
            <MoneyText
              value={netAmount}
              signed
              privacy={isPrivacyMode}
              style={[
                styles.summaryValue,
                { color: netAmount >= 0 ? colors.income : colors.expense },
              ]}
            />
          </View>
        </Card>
      ) : null}
    </View>
  );

  const empty = isInitialLoading ? (
    <EmptyState variant="loading" title="Carregando lançamentos" />
  ) : error ? (
    <EmptyState
      variant="error"
      title="Não foi possível carregar o extrato"
      description={error}
      actionLabel="Tentar novamente"
      onAction={() => void reload()}
    />
  ) : (
    <EmptyState
      icon={hasActiveFilters ? 'search-outline' : 'receipt-outline'}
      title={hasActiveFilters ? 'Nada encontrado com estes filtros' : 'Nenhum lançamento neste período'}
      description={
        hasActiveFilters
          ? 'Ajuste a busca ou limpe os filtros para ver mais.'
          : 'Toque no + para registrar o primeiro.'
      }
      actionLabel={hasActiveFilters ? 'Limpar filtros' : undefined}
      onAction={hasActiveFilters ? clearFilters : undefined}
    />
  );

  return (
    <ScreenContainer
      scrollable={false}
      paddingHorizontal={0}
      contentContainerStyle={styles.container}
      overlay={<RepeatUndoToast actions={actions} />}
    >
      <FlashList
        data={isInitialLoading || error ? [] : items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={
          isLoadingMore ? (
            <ActivityIndicator style={styles.footerLoader} color={colors.primaryLight} />
          ) : null
        }
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={0.4}
        contentContainerStyle={[styles.listContent, { paddingBottom: tabBarClearance }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primaryLight}
            colors={[colors.primary]}
          />
        }
      />

      <TransactionActionModals actions={actions} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 0,
    paddingBottom: 0,
  },
  listContent: {
    paddingHorizontal: layout.screenPadding,
  },
  header: {
    gap: spacing[6],
  },
  screenHeader: {
    paddingHorizontal: 0,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[6],
  },
  veil: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.background,
  },
  summaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  summaryRight: {
    alignItems: 'flex-end',
  },
  summaryLabel: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  summaryHint: {
    ...typography.text.caption,
    color: colors.textMuted,
  },
  summaryValue: {
    ...typography.monetary.subtitle,
  },
  footerLoader: {
    paddingVertical: spacing[8],
  },
});
