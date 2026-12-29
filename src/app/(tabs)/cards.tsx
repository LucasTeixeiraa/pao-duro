import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Columns } from '../../components/Columns';
import { ScreenContainer } from '../../components/ScreenContainer';
import { TopHudHeader } from '../../components/TopHudHeader';
import {
  Button,
  Card,
  ConfirmActionModal,
  EmptyState,
  SectionHeader,
  SegmentedControl,
} from '../../components/ui';
import { AccountActionsSheet } from '../../components/wallet/AccountActionsSheet';
import { AccountFormSheet } from '../../components/wallet/AccountFormSheet';
import { accountLinksEffect } from '../../components/wallet/accountLinks';
import { AdjustBalanceSheet } from '../../components/wallet/AdjustBalanceSheet';
import { CardFormSheet } from '../../components/wallet/CardFormSheet';
import { CreditCardPanel } from '../../components/wallet/CreditCardPanel';
import { PayInvoiceSheet, PayInvoiceTarget } from '../../components/wallet/PayInvoiceSheet';
import { errorMessage } from '../../components/wallet/sheetStyles';
import { TransferPreset, TransferSheet } from '../../components/wallet/TransferSheet';
import { VaultFormSheet } from '../../components/wallet/VaultFormSheet';
import { AccountRow, VaultCard, WalletSummaryCard } from '../../components/wallet/WalletCards';
import { useFinancial } from '../../context/FinancialContext';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { useSheet } from '../../hooks/useSheet';
import { useTabBarClearance } from '../../hooks/useTabBarClearance';
import { layout } from '../../theme/spacing';
import { Account, CreditCard, SavingsGoal } from '../../types';
import { getCardInvoiceState } from '../../utils/billing';
import { fromCents, toCents } from '../../utils/currencyMath';
import { formatCurrency, maskValue } from '../../utils/formatters';

type WalletTab = 'accounts' | 'vaults' | 'cards';

const TABS = [
  { key: 'accounts', label: 'Contas', icon: 'business-outline' },
  { key: 'vaults', label: 'Caixinhas', icon: 'cube-outline' },
  { key: 'cards', label: 'Cartões', icon: 'card-outline' },
] as const;

type DeleteTarget =
  | { kind: 'account'; item: Account }
  | { kind: 'vault'; item: SavingsGoal }
  | { kind: 'card'; item: CreditCard };

export default function WalletScreen() {
  const {
    isLoading,
    accounts,
    savingsGoals,
    creditCards,
    transactions,
    invoicePayments,
    deleteAccount,
    countAccountLinks,
    deleteSavingsGoal,
    deleteCreditCard,
    isPrivacyMode,
  } = useFinancial();
  const router = useRouter();
  const tabBarClearance = useTabBarClearance();
  const expanded = useBreakpoint() === 'expanded';

  const [tab, setTab] = useState<WalletTab>('accounts');
  const actionsSheet = useSheet<Account>();
  const accountSheet = useSheet<Account>();
  const adjustSheet = useSheet<Account>();
  const vaultSheet = useSheet<SavingsGoal>();
  const cardSheet = useSheet<CreditCard>();
  const transferSheet = useSheet<TransferPreset>();
  const paySheet = useSheet<PayInvoiceTarget>();
  const [toDelete, setToDelete] = useState<DeleteTarget | null>(null);
  // O que perde o vínculo com a conta a excluir (mostrado na confirmação)
  const [accountLinks, setAccountLinks] = useState<Awaited<ReturnType<typeof countAccountLinks>> | null>(null);
  const askDeleteAccount = async (acc: Account) => {
    setAccountLinks(
      await countAccountLinks(acc.id).catch((err) => {
        // A confirmação abre mesmo assim, só sem a contagem de vínculos
        console.warn('[Carteira] Falha ao contar os vínculos da conta', err);
        return null;
      })
    );
    setToDelete({ kind: 'account', item: acc });
  };
  const [isDeleting, setIsDeleting] = useState(false);

  const visibleAccounts = useMemo(() => accounts.filter((a) => a.isActive), [accounts]);
  const inAccounts = useMemo(
    () =>
      fromCents(
        visibleAccounts
          .filter((a) => a.type !== 'investment')
          .reduce((sum, a) => sum + toCents(a.balance), 0)
      ),
    [visibleAccounts]
  );
  const inVaults = useMemo(
    () => fromCents(savingsGoals.reduce((sum, g) => sum + toCents(g.currentAmount), 0)),
    [savingsGoals]
  );
  const cardStates = useMemo(
    () =>
      creditCards.map((card, index) => ({
        card,
        // Compras no crédito sem cartão definido contam só no primeiro cartão
        state: getCardInvoiceState(card, transactions, invoicePayments, index === 0),
      })),
    [creditCards, transactions, invoicePayments]
  );
  // Patrimônio líquido: desconta o que falta pagar das faturas fechada e aberta
  const cardDebt = useMemo(
    () =>
      fromCents(
        cardStates
          .filter(({ card }) => card.isActive)
          .reduce(
            (sum, { state }) =>
              sum + toCents(state.open.remaining) + toCents(state.closed?.remaining ?? 0),
            0
          )
      ),
    [cardStates]
  );

  const confirmDelete = async () => {
    if (!toDelete) return;
    setIsDeleting(true);
    try {
      if (toDelete.kind === 'account') await deleteAccount(toDelete.item.id);
      else if (toDelete.kind === 'vault') await deleteSavingsGoal(toDelete.item.id);
      else await deleteCreditCard(toDelete.item.id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setToDelete(null);
    } catch (err) {
      Alert.alert('Não foi possível excluir', errorMessage(err));
    } finally {
      setIsDeleting(false);
    }
  };

  const deleteCopy = (() => {
    if (!toDelete) return { title: '', description: '', effect: undefined };
    const name = toDelete.item.name;
    if (toDelete.kind === 'account') {
      return {
        title: 'Excluir conta',
        description: `Excluir a conta "${name}"? Não dá para desfazer.`,
        effect: accountLinksEffect(accountLinks),
      };
    }
    if (toDelete.kind === 'vault') {
      const saved = toDelete.item.currentAmount;
      return {
        title: 'Excluir caixinha',
        description: `Excluir a caixinha "${name}"? Não dá para desfazer.`,
        effect:
          saved > 0
            ? `Os ${maskValue(formatCurrency(saved), isPrivacyMode)} guardados voltam para o saldo da conta vinculada (ou da conta principal).`
            : 'A caixinha está vazia: nenhum saldo muda.',
      };
    }
    return {
      title: 'Excluir cartão',
      description: `Excluir o cartão "${name}"? Não dá para desfazer.`,
      effect: 'As compras continuam no extrato, sem cartão, e deixam de contar em fatura.',
    };
  })();

  const accountName = (id?: string) => accounts.find((a) => a.id === id)?.name;

  const summary = (
    <WalletSummaryCard
      inAccounts={inAccounts}
      inVaults={inVaults}
      cardDebt={cardDebt}
      isPrivacyMode={isPrivacyMode}
    />
  );
  const sections: Record<WalletTab, React.ReactNode> = {
    accounts: (
      <>
        {visibleAccounts.length === 0 ? (
          <Card variant="default">
            <EmptyState
              compact
              icon="business-outline"
              title="Nenhuma conta cadastrada"
              description="Cadastre a conta do banco, o vale ou o dinheiro em mãos para acompanhar o saldo."
            />
          </Card>
        ) : (
          <Card variant="default" padding="none">
            {visibleAccounts.map((acc, index) => (
              <AccountRow
                key={acc.id}
                account={acc}
                vaults={savingsGoals.filter((g) => g.accountId === acc.id)}
                isPrivacyMode={isPrivacyMode}
                onPress={() => actionsSheet.open(acc)}
                divider={index < visibleAccounts.length - 1}
              />
            ))}
          </Card>
        )}
        {visibleAccounts.length > 0 ? (
          <Button
            label="Transferir"
            icon="swap-horizontal"
            fullWidth
            onPress={() => transferSheet.open()}
          />
        ) : null}
        <Button label="Nova conta" variant="secondary" icon="add" fullWidth onPress={() => accountSheet.open()} />
      </>
    ),
    vaults: (
      <>
        {savingsGoals.length === 0 ? (
          <Card variant="default">
            <EmptyState
              compact
              icon="cube-outline"
              title="Nenhuma caixinha criada"
              description="Separe dinheiro para a reserva, uma viagem ou qualquer objetivo."
            />
          </Card>
        ) : (
          savingsGoals.map((vault) => (
            <VaultCard
              key={vault.id}
              vault={vault}
              accountName={accountName(vault.accountId)}
              isPrivacyMode={isPrivacyMode}
              onDeposit={() => transferSheet.open({ kind: 'bank_to_vault', vaultId: vault.id })}
              onWithdraw={() => transferSheet.open({ kind: 'vault_to_bank', vaultId: vault.id })}
              onEdit={() => vaultSheet.open(vault)}
              onDelete={() => setToDelete({ kind: 'vault', item: vault })}
            />
          ))
        )}
        <Button label="Nova caixinha" variant="secondary" icon="add" fullWidth onPress={() => vaultSheet.open()} />
      </>
    ),
    cards: (
      <>
        {cardStates.length === 0 ? (
          <Card variant="default">
            <EmptyState
              compact
              icon="card-outline"
              title="Nenhum cartão cadastrado"
              description="Com um cartão cadastrado, as compras no crédito vão para a fatura em vez de sair da conta."
            />
          </Card>
        ) : (
          cardStates.map(({ card, state }) => (
            <CreditCardPanel
              key={card.id}
              card={card}
              state={state}
              linkedAccount={accounts.find((a) => a.id === card.accountId) ?? null}
              isPrivacyMode={isPrivacyMode}
              onPay={(invoice) => paySheet.open({ card, invoice })}
              onEdit={() => cardSheet.open(card)}
              onDelete={() => setToDelete({ kind: 'card', item: card })}
            />
          ))
        )}
        <Button label="Novo cartão" variant="secondary" icon="add" fullWidth onPress={() => cardSheet.open()} />
      </>
    ),
  };

  return (
    <ScreenContainer
      wide
      paddingHorizontal={layout.screenPadding}
      contentContainerStyle={[styles.content, { paddingBottom: tabBarClearance }]}
    >
      <TopHudHeader title="Carteira" style={styles.header} />

      {isLoading ? (
        <EmptyState variant="loading" title="Carregando a carteira" />
      ) : expanded ? (
        // No computador as três seções cabem de uma vez
        <Columns
          left={
            <>
              {summary}
              <SectionHeader title="Contas" />
              {sections.accounts}
            </>
          }
          right={
            <>
              <SectionHeader title="Cartões" />
              {sections.cards}
              <SectionHeader title="Caixinhas" />
              {sections.vaults}
            </>
          }
        />
      ) : (
        <>
          {summary}
          <SegmentedControl options={TABS} value={tab} onChange={setTab} accessibilityLabel="Seções da Carteira" />
          {sections[tab]}
        </>
      )}

      <AccountActionsSheet
        visible={actionsSheet.visible}
        account={actionsSheet.payload}
        isPrivacyMode={isPrivacyMode}
        onClose={actionsSheet.close}
        onStatement={(acc) =>
          router.push({ pathname: '/(tabs)/transactions', params: { account: acc.id, at: String(Date.now()) } })
        }
        onTransfer={(acc) => transferSheet.open({ kind: 'bank_to_bank', accountId: acc.id })}
        onAdjust={(acc) => adjustSheet.open(acc)}
        onEdit={(acc) => accountSheet.open(acc)}
      />
      <AccountFormSheet
        key={`account-${accountSheet.sheetKey}`}
        visible={accountSheet.visible}
        account={accountSheet.payload}
        onClose={accountSheet.close}
        onRequestDelete={(acc) => {
          accountSheet.close();
          void askDeleteAccount(acc);
        }}
      />
      <AdjustBalanceSheet
        key={`adjust-${adjustSheet.sheetKey}`}
        visible={adjustSheet.visible}
        account={adjustSheet.payload}
        onClose={adjustSheet.close}
      />
      <VaultFormSheet
        key={`vault-${vaultSheet.sheetKey}`}
        visible={vaultSheet.visible}
        vault={vaultSheet.payload}
        onClose={vaultSheet.close}
      />
      <CardFormSheet
        key={`card-${cardSheet.sheetKey}`}
        visible={cardSheet.visible}
        card={cardSheet.payload}
        onClose={cardSheet.close}
      />
      <TransferSheet
        key={`transfer-${transferSheet.sheetKey}`}
        visible={transferSheet.visible}
        preset={transferSheet.payload}
        onClose={transferSheet.close}
      />
      <PayInvoiceSheet
        key={`pay-${paySheet.sheetKey}`}
        visible={paySheet.visible}
        target={paySheet.payload}
        onClose={paySheet.close}
      />

      <ConfirmActionModal
        visible={Boolean(toDelete)}
        variant="danger"
        title={deleteCopy.title}
        description={deleteCopy.description}
        accountingEffect={deleteCopy.effect}
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        isLoading={isDeleting}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 0,
    gap: layout.cardGap,
  },
  header: {
    paddingHorizontal: 0,
  },
});
