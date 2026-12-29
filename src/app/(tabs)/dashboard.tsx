import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { DailySafeBudgetCard } from '../../components/DailySafeBudgetCard';
import { Columns } from '../../components/Columns';
import { BalanceHeroCard } from '../../components/home/BalanceHeroCard';
import { CoupleBalanceCard } from '../../components/home/CoupleBalanceCard';
import { HomeEventCard } from '../../components/events/EventSections';
import { HomeHouseCard, HomePocketCard } from '../../components/home/HomeHouseCard';
import { HomeToolbar } from '../../components/home/HomeToolbar';
import { ForecastCard } from '../../components/home/ForecastCard';
import { HomeTasksCard } from '../../components/home/HomeTasksCard';
import { SavingHighlightCard } from '../../components/home/SavingHighlightCard';
import { UpcomingBillsCard } from '../../components/home/UpcomingBillsCard';
import { RepeatUndoToast } from '../../components/RepeatUndoToast';
import { ScreenContainer } from '../../components/ScreenContainer';
import { TopHudHeader } from '../../components/TopHudHeader';
import { TransactionActionModals } from '../../components/TransactionActionModals';
import { BackupReminderCard } from '../../components/web/BackupReminderCard';
import { rowPosition, TransactionItem } from '../../components/TransactionItem';
import { Card, EmptyState, SectionHeader } from '../../components/ui';
import { useFinancial } from '../../context/FinancialContext';
import { SETTING_KEYS } from '../../db/repositories';
import { useBooleanSetting } from '../../hooks/useBooleanSetting';
import { requestFixedLaunch } from '../../hooks/fixedLaunchStore';
import { useFixedLaunchLink } from '../../hooks/useFixedLaunchLink';
import { useTabBarClearance } from '../../hooks/useTabBarClearance';
import { useTransactionActions } from '../../hooks/useTransactionActions';
import { UpcomingBill, useUpcomingBills } from '../../hooks/useUpcomingBills';
import { colors } from '../../theme/colors';
import { layout } from '../../theme/spacing';
import { getOutstandingInvoicesTotal, isCreditMethodName } from '../../utils/billing';
import { isExpenseClassification } from '../../utils/classification';
import { fromCents, toCents } from '../../utils/currencyMath';

const isCreditPurchase = (tx: { creditCardId?: string; paymentMethodName?: string }) =>
  Boolean(tx.creditCardId) || isCreditMethodName(tx.paymentMethodName);

export default function HomeScreen() {
  const router = useRouter();
  const {
    isLoading,
    dashboardPeriod,
    selectedMonthSummary,
    selectedMonthTransactions,
    accounts,
    savingsGoals,
    creditCards,
    invoicePayments,
    transactions,
    dailySafeBudget,
    isPrivacyMode,
    reloadAllData,
    sharedSummary,
    isSharedAccountActive,
    isSingleIncome,
    household,
    dashboardCostMode,
    setDashboardCostMode,
  } = useFinancial();

  const withoutIncome = isSingleIncome && household.earner === 'partner';

  useFixedLaunchLink();
  const actions = useTransactionActions();
  const upcomingBills = useUpcomingBills();
  const tabBarClearance = useTabBarClearance();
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
      if (bill.fixedExpenseId) requestFixedLaunch({ fixedExpenseId: bill.fixedExpenseId, dueDate: bill.dueDate });
      else router.push('/(tabs)/cards');
    },
    [router]
  );

  return (
    <ScreenContainer
      wide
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
      <TopHudHeader title="Início" />
      <Columns left={<HomeToolbar />} right={null} />

      {isLoading ? (
        <EmptyState variant="loading" title="Carregando seus dados" />
      ) : (
        <Columns
          left={
            <>
              <BackupReminderCard />
              <HomeTasksCard />

              {withoutIncome ? (
                // Sem renda própria, saldo e "para gastar hoje" não dizem nada: vale o orçamento da casa
                <>
                  <HomeHouseCard />
                  <HomePocketCard balance={totalBalance} />
                </>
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
                    showCostMode={isSharedAccountActive && !isSingleIncome}
                    costMode={dashboardCostMode}
                    onChangeCostMode={setDashboardCostMode}
                  />

                  <View style={styles.row}>
                    <DailySafeBudgetCard data={dailySafeBudget} isPrivacyMode={isPrivacyMode} />
                  </View>

                  <ForecastCard isPrivacyMode={isPrivacyMode} />
                </>
              )}

              <HomeEventCard />
              <SavingHighlightCard />
            </>
          }
          right={
            <>
              {isSharedAccountActive && !withoutIncome ? <HomeHouseCard onlyWithBudget={!isSingleIncome} /> : null}
              {isSharedAccountActive && !isSingleIncome ? (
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

              <View>
                <SectionHeader
                  title="Últimos lançamentos"
                  actionLabel="Ver extrato"
                  onAction={() => router.push('/(tabs)/transactions')}
                />
                {recentTransactions.length > 0 ? (
                  recentTransactions.map((tx, index) => (
                    <TransactionItem
                      key={tx.id}
                      transaction={tx}
                      position={rowPosition(index, recentTransactions.length)}
                      {...actions.itemHandlers}
                    />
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
          }
        />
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
