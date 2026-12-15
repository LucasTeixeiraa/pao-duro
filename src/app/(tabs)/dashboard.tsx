import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AchievementsWidget } from '../../components/AchievementsWidget';
import { CategoryPieChart } from '../../components/CategoryPieChart';
import { DailySafeBudgetCard } from '../../components/DailySafeBudgetCard';
import { FinancialHealthCard } from '../../components/FinancialHealthCard';
import { BalanceHeroCard } from '../../components/home/BalanceHeroCard';
import { CoupleBalanceCard } from '../../components/home/CoupleBalanceCard';
import { HomeQuickActions, HomeToolbar } from '../../components/home/HomeToolbar';
import { InboxHomeNotice } from '../../components/home/InboxHomeNotice';
import { MonthCloseCard } from '../../components/home/MonthCloseCard';
import { MonthForecastCard } from '../../components/home/MonthForecastCard';
import { CashFlowCard } from '../../components/home/CashFlowCard';
import { UpcomingBillsCard } from '../../components/home/UpcomingBillsCard';
import { InsightsWidget } from '../../components/InsightsWidget';
import { MonthlyHistoryChart } from '../../components/MonthlyHistoryChart';
import { PaymentMethodsBreakdown } from '../../components/PaymentMethodsBreakdown';
import { SavingsGoalsWidget } from '../../components/SavingsGoalsWidget';
import { RepeatUndoToast } from '../../components/RepeatUndoToast';
import { ScreenContainer } from '../../components/ScreenContainer';
import { TopHudHeader } from '../../components/TopHudHeader';
import { TransactionActionModals } from '../../components/TransactionActionModals';
import { TransactionItem } from '../../components/TransactionItem';
import { Card, EmptyState, SectionHeader, SegmentedControl } from '../../components/ui';
import { useFinancial } from '../../context/FinancialContext';
import { SETTING_KEYS } from '../../db/repositories';
import { useBooleanSetting } from '../../hooks/useBooleanSetting';
import { useMonthForecast } from '../../hooks/useMonthForecast';
import { useCashFlowProjection } from '../../hooks/useCashFlowProjection';
import { useTabBarClearance } from '../../hooks/useTabBarClearance';
import { useTransactionActions } from '../../hooks/useTransactionActions';
import { UpcomingBill, useUpcomingBills } from '../../hooks/useUpcomingBills';
import { colors } from '../../theme/colors';
import { layout } from '../../theme/spacing';
import { getOutstandingInvoicesTotal, isCreditMethodName } from '../../utils/billing';
import { isExpenseClassification } from '../../utils/classification';
import { fromCents, toCents } from '../../utils/currencyMath';

type HomeSection = 'resumo' | 'graficos' | 'diagnostico';

const SECTIONS = [
  { key: 'resumo', label: 'Resumo', icon: 'grid-outline' },
  { key: 'graficos', label: 'Gráficos', icon: 'bar-chart-outline' },
  { key: 'diagnostico', label: 'Diagnóstico', icon: 'fitness-outline' },
] as const;

const isCreditPurchase = (tx: { creditCardId?: string; paymentMethodName?: string }) =>
  Boolean(tx.creditCardId) || isCreditMethodName(tx.paymentMethodName);

export default function HomeScreen() {
  const router = useRouter();
  const {
    isLoading,
    selectedMonth,
    setSelectedMonth,
    dashboardPeriod,
    selectedMonthSummary,
    selectedMonthTransactions,
    selectedMonthCategoryExpenses,
    accounts,
    savingsGoals,
    creditCards,
    invoicePayments,
    transactions,
    monthlyHistory,
    paymentMethodExpenses,
    dailySpendingTrend,
    financialInsights,
    dailySafeBudget,
    achievements,
    activeStreakDays,
    isPrivacyMode,
    reloadAllData,
    sharedSummary,
    isSharedAccountActive,
    dashboardCostMode,
    setDashboardCostMode,
  } = useFinancial();

  const actions = useTransactionActions();
  const upcomingBills = useUpcomingBills();
  const forecast = useMonthForecast();
  const cashFlow = useCashFlowProjection();
  const tabBarClearance = useTabBarClearance();
  const [section, setSection] = useState<HomeSection>('resumo');
  const [refreshing, setRefreshing] = useState(false);
  const [discountInvoices] = useBooleanSetting(SETTING_KEYS.discountInvoicesFromBalance, false);

  // Saldo disponível: contas ativas, sem investimentos (caixinhas aparecem à parte)
  const totalBalance = useMemo(
    () =>
      fromCents(
        accounts
          .filter((a) => a.isActive && a.type !== 'investment')
          .reduce((sum, a) => sum + toCents(a.balance), 0)
      ),
    [accounts]
  );
  const vaultTotal = useMemo(
    () => fromCents(savingsGoals.reduce((sum, g) => sum + toCents(g.currentAmount), 0)),
    [savingsGoals]
  );
  // Compras no crédito do período: não saíram de nenhuma conta ainda
  const creditInPeriod = useMemo(
    () =>
      fromCents(
        selectedMonthTransactions
          .filter(
            (tx) =>
              isExpenseClassification(tx.classification) && isCreditPurchase(tx)
          )
          .reduce((sum, tx) => sum + toCents(tx.amount), 0)
      ),
    [selectedMonthTransactions]
  );
  // Faturas a pagar (fechada + aberta): opcionalmente descontadas do saldo
  const invoiceDebt = useMemo(
    () => (discountInvoices ? getOutstandingInvoicesTotal(creditCards, transactions, invoicePayments) : 0),
    [discountInvoices, creditCards, transactions, invoicePayments]
  );
  const recentTransactions = useMemo(
    () => selectedMonthTransactions.slice(0, 5),
    [selectedMonthTransactions]
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await reloadAllData();
    } finally {
      setRefreshing(false);
    }
  }, [reloadAllData]);

  const handlePressBill = useCallback(
    (bill: UpcomingBill) => {
      router.push(bill.kind === 'invoice' ? '/(tabs)/cards' : '/calendar');
    },
    [router]
  );

  return (
    <ScreenContainer
      overlay={<RepeatUndoToast actions={actions} />}
      paddingHorizontal={layout.screenPadding}
      contentContainerStyle={[styles.content, { paddingBottom: tabBarClearance }]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primaryLight}
          colors={[colors.primary]}
        />
      }
    >
      <TopHudHeader title="Início" actions={<HomeQuickActions />} />
      <HomeToolbar />
      <InboxHomeNotice />

      {isLoading ? (
        <EmptyState variant="loading" title="Carregando seus dados" />
      ) : (
        <>
          <BalanceHeroCard
            totalBalance={totalBalance}
            vaultTotal={vaultTotal}
            openInvoices={creditInPeriod}
            invoiceDebt={discountInvoices ? invoiceDebt : undefined}
            income={selectedMonthSummary.totalIncome}
            expense={selectedMonthSummary.totalExpense}
            periodLabel={dashboardPeriod.label}
            isPrivacyMode={isPrivacyMode}
            showCostMode={isSharedAccountActive}
            costMode={dashboardCostMode}
            onChangeCostMode={setDashboardCostMode}
          />

          <View style={styles.row}>
            <DailySafeBudgetCard data={dailySafeBudget} isPrivacyMode={isPrivacyMode} />
          </View>

          <MonthCloseCard />

          <MonthForecastCard forecast={forecast} isPrivacyMode={isPrivacyMode} />

          {cashFlow.hasBalances ? <CashFlowCard data={cashFlow} isPrivacyMode={isPrivacyMode} /> : null}

          {isSharedAccountActive ? (
            <CoupleBalanceCard
              summary={sharedSummary}
              isPrivacyMode={isPrivacyMode}
              onPress={() =>
                router.push({
                  pathname: '/goals',
                  params: { tab: 'couple', view: 'settlement', at: String(Date.now()) },
                })
              }
            />
          ) : null}

          <SegmentedControl
            options={SECTIONS}
            value={section}
            onChange={setSection}
            accessibilityLabel="Seções do Início"
          />

          {section === 'resumo' ? (
            <>
              <View>
                <SectionHeader
                  title="Próximas contas e faturas"
                  actionLabel="Calendário"
                  onAction={() => router.push('/calendar')}
                />
                <UpcomingBillsCard
                  bills={upcomingBills}
                  isPrivacyMode={isPrivacyMode}
                  onPressBill={handlePressBill}
                />
              </View>

              <CategoryPieChart
                data={selectedMonthCategoryExpenses}
                transactions={selectedMonthTransactions}
                periodLabel={dashboardPeriod.label}
                isPrivacyMode={isPrivacyMode}
              />

              <View>
                <SectionHeader
                  title="Últimos lançamentos"
                  actionLabel="Ver extrato"
                  onAction={() => router.push('/(tabs)/transactions')}
                />
                {recentTransactions.length > 0 ? (
                  recentTransactions.map((tx) => (
                    <TransactionItem key={tx.id} transaction={tx} {...actions.itemHandlers} />
                  ))
                ) : (
                  <Card variant="default">
                    <EmptyState
                      compact
                      icon="receipt-outline"
                      title="Nenhum lançamento neste período"
                      description="Toque no + para registrar o primeiro."
                      actionLabel="Lançar agora"
                      onAction={() => router.push('/(tabs)')}
                    />
                  </Card>
                )}
              </View>
            </>
          ) : null}

          {section === 'graficos' ? (
            <>
              <MonthlyHistoryChart
                data={monthlyHistory}
                selectedMonthKey={selectedMonth}
                onSelectMonth={setSelectedMonth}
                isPrivacyMode={isPrivacyMode}
              />
              <PaymentMethodsBreakdown
                data={paymentMethodExpenses}
                isPrivacyMode={isPrivacyMode}
                periodLabel={dashboardPeriod.label}
              />
            </>
          ) : null}

          {section === 'diagnostico' ? (
            <>
              <FinancialHealthCard
                trend={dailySpendingTrend}
                isPrivacyMode={isPrivacyMode}
                periodLabel={dashboardPeriod.label}
              />
              <InsightsWidget insights={financialInsights} />
              <SavingsGoalsWidget goals={savingsGoals} isPrivacyMode={isPrivacyMode} />
              <AchievementsWidget achievements={achievements} streakDays={activeStreakDays} />
            </>
          ) : null}
        </>
      )}

      <TransactionActionModals actions={actions} onEditClosed={() => void reloadAllData()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 0,
    gap: layout.cardGap,
  },
  row: {
    flexDirection: 'row',
  },
});
