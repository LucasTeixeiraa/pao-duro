import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { AnalysisSection } from '../../components/analysis/AnalysisSection';
import { CoupleSection, CoupleView } from '../../components/couple/CoupleSection';
import { CoupleSyncPairingModal } from '../../components/couple/CoupleSyncPairingModal';
import { MonthSelector } from '../../components/MonthSelector';
import { BudgetLimitSheet } from '../../components/plan/BudgetLimitSheet';
import { BudgetList } from '../../components/plan/BudgetList';
import { ScreenContainer } from '../../components/ScreenContainer';
import { TopHudHeader } from '../../components/TopHudHeader';
import {
  Button,
  Card,
  ConfirmActionModal,
  EmptyState,
  MoneyText,
  SectionHeader,
  SegmentedControl,
} from '../../components/ui';
import { errorMessage } from '../../components/wallet/sheetStyles';
import { TransferPreset, TransferSheet } from '../../components/wallet/TransferSheet';
import { clearVaultRequest, useVaultRequest } from '../../hooks/depositRequestStore';
import { VaultFormSheet } from '../../components/wallet/VaultFormSheet';
import { OpenInstallmentsCard } from '../../components/plan/OpenInstallmentsCard';
import { VaultCard } from '../../components/wallet/WalletCards';
import { useFinancial } from '../../context/FinancialContext';
import { getProvisionPlan, ProvisionPlan } from '../../domain/savings/annualProvision';
import { getContributionStatus } from '../../domain/savings/scheduledContribution';
import { useSheet } from '../../hooks/useSheet';
import { useTabBarClearance } from '../../hooks/useTabBarClearance';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Category, SavingsGoal } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { formatCurrency, getCurrentMonthKey, getTodayDateString, maskValue } from '../../utils/formatters';

type PlanTab = 'plan' | 'analysis' | 'couple';

const SOLO_TABS = [
  { key: 'plan', label: 'Tetos e metas' },
  { key: 'analysis', label: 'Análises' },
] as const;
const COUPLE_TABS = [...SOLO_TABS, { key: 'couple', label: 'A Dois', color: colors.coupleLight }] as const;
const tabFromParam = (value?: string): PlanTab | null =>
  value === 'couple' || value === 'analysis' ? value : null;

export default function PlanScreen() {
  const router = useRouter();
  const {
    isLoading,
    accounts,
    allCategories,
    savingsGoals,
    fixedExpenses,
    transactions,
    deleteSavingsGoal,
    categoryBudgets,
    dashboardPeriod,
    isSharedAccountActive,
    refreshSharedAccountStatus,
    reloadAllData,
    isPrivacyMode,
    setSelectedMonth,
  } = useFinancial();
  const tabBarClearance = useTabBarClearance();
  // Ex.: card do casal no Início → /goals?tab=couple&view=settlement&at=<agora>
  const params = useLocalSearchParams<{ tab?: string; view?: string; at?: string }>();

  const [tab, setTab] = useState<PlanTab>(tabFromParam(params.tab) ?? 'plan');
  const [seenAt, setSeenAt] = useState(params.at);
  if (params.at !== seenAt) {
    setSeenAt(params.at);
    const requested = tabFromParam(params.tab);
    if (requested) setTab(requested);
  }
  const requestedView: CoupleView | undefined =
    params.view === 'settlement' || params.view === 'summary' ? params.view : undefined;
  const vaultSheet = useSheet<SavingsGoal>();
  const transferSheet = useSheet<TransferPreset>();
  const budgetSheet = useSheet<{ category: Category; suggestedCents?: number }>();
  const [goalToDelete, setGoalToDelete] = useState<SavingsGoal | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pairingVisible, setPairingVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const monthKey = dashboardPeriod.monthKey || getCurrentMonthKey();
  // Sem pareamento a seção "A Dois" não existe
  const activeTab: PlanTab = tab === 'couple' && !isSharedAccountActive ? 'plan' : tab;

  // Caixinhas de despesa anual: quanto falta para a próxima cobrança
  const provisions = useMemo(() => {
    const today = getTodayDateString();
    const plans = new Map<string, ProvisionPlan>();
    for (const g of savingsGoals) {
      const fixed = g.provisionFixedId ? fixedExpenses.find((f) => f.id === g.provisionFixedId) : undefined;
      const plan = fixed ? getProvisionPlan(fixed, g, transactions, today) : null;
      if (plan) plans.set(g.id, plan);
    }
    return plans;
  }, [savingsGoals, fixedExpenses, transactions]);
  const contributions = useMemo(() => {
    const today = getTodayDateString();
    return new Map(savingsGoals.map((g) => [g.id, getContributionStatus(g, transactions, today)]));
  }, [savingsGoals, transactions]);
  const openDeposit = useCallback(
    (goalId: string) => {
      const remaining = contributions.get(goalId)?.remaining ?? 0;
      transferSheet.open({ kind: 'bank_to_vault', vaultId: goalId, cents: remaining > 0 ? toCents(remaining) : undefined });
    },
    [contributions, transferSheet]
  );
  // Aviso de aporte, pergunta do salário ou dica de resgate: abre a folha uma vez e limpa o pedido
  const vaultRequest = useVaultRequest();
  useEffect(() => {
    if (isLoading || !vaultRequest) return;
    clearVaultRequest();
    if (!savingsGoals.some((g) => g.id === vaultRequest.goalId)) return;
    if (vaultRequest.kind === 'deposit') openDeposit(vaultRequest.goalId);
    else transferSheet.open({ kind: 'vault_to_bank', vaultId: vaultRequest.goalId, cents: vaultRequest.cents });
  }, [isLoading, vaultRequest, savingsGoals, openDeposit, transferSheet]);

  const goalsSummary = useMemo(() => {
    const saved = savingsGoals.reduce((sum, g) => sum + toCents(g.currentAmount), 0);
    const withTarget = savingsGoals.filter((g) => g.targetAmount > 0);
    const done = withTarget.filter((g) => g.currentAmount >= g.targetAmount).length;
    return { saved: fromCents(saved), withTarget: withTarget.length, done };
  }, [savingsGoals]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await reloadAllData();
    } finally {
      setRefreshing(false);
    }
  }, [reloadAllData]);

  const confirmDeleteGoal = async () => {
    if (!goalToDelete) return;
    setIsDeleting(true);
    try {
      await deleteSavingsGoal(goalToDelete.id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setGoalToDelete(null);
    } catch (err) {
      Alert.alert('Não foi possível excluir', errorMessage(err));
    } finally {
      setIsDeleting(false);
    }
  };

  const openSuggestedLimit = (categoryId: string, suggestedCents: number) => {
    const category = allCategories.find((c) => c.id === categoryId);
    if (category) budgetSheet.open({ category, suggestedCents });
  };
  const accountName = (id?: string) => accounts.find((a) => a.id === id)?.name;

  return (
    <ScreenContainer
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
      <TopHudHeader title="Planejar" subtitle="Tetos, metas e análises" />
      <MonthSelector currentMonthKey={monthKey} onMonthChange={setSelectedMonth} />

      <SegmentedControl<PlanTab>
        options={isSharedAccountActive ? COUPLE_TABS : SOLO_TABS}
        value={activeTab}
        onChange={setTab}
        accessibilityLabel="Seções do Planejar"
      />

      {isLoading ? (
        <EmptyState variant="loading" title="Carregando o planejamento" />
      ) : activeTab === 'couple' ? (
        <CoupleSection monthKey={monthKey} requestedView={requestedView} requestToken={params.at} />
      ) : activeTab === 'analysis' ? (
        <AnalysisSection monthKey={monthKey} onCreateLimit={openSuggestedLimit} />
      ) : (
        <>
          <View>
            <SectionHeader
              title="Tetos do mês"
              actionLabel="Definir"
              onAction={() => router.push('/categories')}
            />
            <BudgetList
              budgets={categoryBudgets}
              isPrivacyMode={isPrivacyMode}
              onDefine={() => router.push('/categories')}
              onEdit={(category) => budgetSheet.open({ category })}
            />
          </View>

          <OpenInstallmentsCard isPrivacyMode={isPrivacyMode} />

          <View style={styles.section}>
            <SectionHeader title="Metas" actionLabel="Nova meta" onAction={() => vaultSheet.open()} />
            {savingsGoals.length === 0 ? (
              <Card variant="default">
                <EmptyState
                  compact
                  icon="flag-outline"
                  title="Nenhuma meta criada"
                  description="Crie uma caixinha com valor alvo para acompanhar quanto falta."
                  actionLabel="Criar meta"
                  onAction={() => vaultSheet.open()}
                />
              </Card>
            ) : (
              <>
                <Text style={styles.summary}>
                  <MoneyText value={goalsSummary.saved} privacy={isPrivacyMode} /> guardados
                  {goalsSummary.withTarget > 0
                    ? ` · ${goalsSummary.done} de ${goalsSummary.withTarget} ${goalsSummary.withTarget === 1 ? 'meta atingida' : 'metas atingidas'}`
                    : ''}
                </Text>
                {savingsGoals.map((goal) => (
                  <VaultCard
                    key={goal.id}
                    vault={goal}
                    accountName={accountName(goal.accountId)}
                    isPrivacyMode={isPrivacyMode}
                    contribution={contributions.get(goal.id) ?? undefined}
                    provision={provisions.get(goal.id)}
                    onDeposit={() => openDeposit(goal.id)}
                    onWithdraw={() => transferSheet.open({ kind: 'vault_to_bank', vaultId: goal.id })}
                    onEdit={() => vaultSheet.open(goal)}
                    onDelete={() => setGoalToDelete(goal)}
                  />
                ))}
              </>
            )}
          </View>

          <View>
            <SectionHeader title="Ferramentas" />
            <View style={styles.tools}>
              <Button label="Categorias" variant="secondary" size="sm" icon="pricetags-outline" onPress={() => router.push('/categories')} />
              <Button label="Calendário" variant="secondary" size="sm" icon="calendar-outline" onPress={() => router.push('/calendar')} />
              <Button label="Importar" variant="secondary" size="sm" icon="download-outline" onPress={() => router.push('/import')} />
            </View>
          </View>

          {!isSharedAccountActive ? (
            <Card variant="default">
              <EmptyState
                compact
                icon="people-outline"
                title="Divide despesas com alguém?"
                description="Pareie os dois aparelhos para ratear pela renda e acertar as contas no fim do mês."
                actionLabel="Parear aparelhos"
                onAction={() => setPairingVisible(true)}
              />
            </Card>
          ) : null}
        </>
      )}

      <BudgetLimitSheet
        key={`budget-${budgetSheet.sheetKey}`}
        visible={budgetSheet.visible}
        category={budgetSheet.payload?.category ?? null}
        suggestedCents={budgetSheet.payload?.suggestedCents}
        onClose={budgetSheet.close}
        onMoreOptions={() => router.push('/categories')}
      />
      <VaultFormSheet
        key={`vault-${vaultSheet.sheetKey}`}
        visible={vaultSheet.visible}
        vault={vaultSheet.payload}
        onClose={vaultSheet.close}
      />
      <TransferSheet
        key={`transfer-${transferSheet.sheetKey}`}
        visible={transferSheet.visible}
        preset={transferSheet.payload}
        onClose={transferSheet.close}
      />
      <CoupleSyncPairingModal
        visible={pairingVisible}
        onClose={() => {
          setPairingVisible(false);
          void refreshSharedAccountStatus();
        }}
        onPairingComplete={() => void refreshSharedAccountStatus()}
      />
      <ConfirmActionModal
        visible={Boolean(goalToDelete)}
        variant="danger"
        title="Excluir meta"
        description={goalToDelete ? `Excluir "${goalToDelete.name}"? Não dá para desfazer.` : ''}
        accountingEffect={
          goalToDelete && goalToDelete.currentAmount > 0
            ? `Os ${maskValue(formatCurrency(goalToDelete.currentAmount), isPrivacyMode)} guardados voltam para o saldo da conta vinculada (ou da conta principal).`
            : 'A meta está vazia: nenhum saldo muda.'
        }
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        isLoading={isDeleting}
        onClose={() => setGoalToDelete(null)}
        onConfirm={confirmDeleteGoal}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 0,
    gap: layout.cardGap,
  },
  section: {
    gap: spacing[4],
  },
  summary: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  tools: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
});
