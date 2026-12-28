import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import type { ProvisionPlan } from '../../domain/savings/annualProvision';
import type { ContributionStatus } from '../../domain/savings/scheduledContribution';
import { Account, SavingsGoal } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { formatDateOnlyBR, formatMonthLongBR, formatPercentage } from '../../utils/formatters';
import { Button, Card, CardDivider, IconButton, MoneyText, ProgressBar } from '../ui';
import { ACCOUNT_TYPE_LABELS, accountTypeIcon } from './AccountFormSheet';
import { WalletHelpButton } from './WalletHelpButton';

// ─── Resumo ──────────────────────────────────────────────────────────────────

interface WalletSummaryCardProps {
  inAccounts: number;
  inVaults: number;
  /** O que falta pagar das faturas (fechada + aberta) dos cartões ativos */
  cardDebt: number;
  isPrivacyMode: boolean;
}

/**
 * Patrimônio líquido = contas + caixinhas − faturas em aberto.
 * O bruto (sem descontar os cartões) aparece logo abaixo.
 */
export const WalletSummaryCard: React.FC<WalletSummaryCardProps> = ({
  inAccounts,
  inVaults,
  cardDebt,
  isPrivacyMode,
}) => {
  const gross = Math.round((inAccounts + inVaults) * 100) / 100;
  const net = Math.round((gross - cardDebt) * 100) / 100;
  return (
    <Card variant="highlight" accent={colors.primary}>
      <View style={styles.summaryTop}>
        <Text style={styles.caption}>Patrimônio líquido</Text>
        <WalletHelpButton />
      </View>
      <MoneyText
        value={net}
        privacy={isPrivacyMode}
        style={[styles.hero, net < 0 && { color: colors.expense }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      />
      {cardDebt > 0 ? (
        <Text style={styles.caption}>
          Bruto <MoneyText value={gross} privacy={isPrivacyMode} />
          {' − faturas '}
          <MoneyText value={cardDebt} privacy={isPrivacyMode} />
        </Text>
      ) : null}
      <CardDivider style={styles.divider} />
      <View style={styles.metrics}>
        <View style={styles.metric}>
          <Text style={styles.caption}>Em contas</Text>
          <MoneyText value={inAccounts} privacy={isPrivacyMode} style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit />
        </View>
        <View style={styles.metric}>
          <Text style={styles.caption}>Em caixinhas</Text>
          <MoneyText
            value={inVaults}
            privacy={isPrivacyMode}
            style={[styles.metricValue, { color: colors.vaultLight }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          />
        </View>
        <View style={styles.metric}>
          <Text style={styles.caption}>Faturas</Text>
          <MoneyText
            value={cardDebt}
            privacy={isPrivacyMode}
            style={[styles.metricValue, cardDebt > 0 && { color: colors.expense }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          />
        </View>
      </View>
    </Card>
  );
};

// ─── Conta ───────────────────────────────────────────────────────────────────

interface AccountRowProps {
  account: Account;
  /** Caixinhas vinculadas a esta conta */
  vaults: SavingsGoal[];
  isPrivacyMode: boolean;
  /** Abre as ações da conta (lançamentos, transferir, ajustar, editar) */
  onPress: () => void;
  divider: boolean;
}

/** Uma linha por conta; o que dá para fazer com ela aparece ao tocar. */
export const AccountRow: React.FC<AccountRowProps> = ({ account, vaults, isPrivacyMode, onPress, divider }) => {
  const vaultTotal = fromCents(vaults.reduce((sum, v) => sum + toCents(v.currentAmount), 0));
  const typeLabel = ACCOUNT_TYPE_LABELS[account.type];
  // "Dinheiro / Dinheiro" não acrescenta nada
  const showType = typeLabel.toLowerCase() !== account.name.toLowerCase();
  return (
    <TouchableOpacity
      style={[styles.accountRow, divider && styles.rowDivider]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`Conta ${account.name}: ver lançamentos, transferir, ajustar ou editar`}
    >
      <View style={[styles.iconBubble, { backgroundColor: withAlpha(account.color, 0.16) }]}>
        <Ionicons name={accountTypeIcon(account.type)} size={layout.iconMd} color={account.color} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.title} numberOfLines={1}>
          {account.name}
        </Text>
        {showType || vaults.length > 0 ? (
          <Text style={styles.caption} numberOfLines={1}>
            {showType ? typeLabel : null}
            {vaults.length > 0 ? (
              <>
                {`${showType ? ' · ' : ''}${vaults.length} ${vaults.length === 1 ? 'caixinha' : 'caixinhas'} (`}
                <MoneyText value={vaultTotal} privacy={isPrivacyMode} />)
              </>
            ) : null}
          </Text>
        ) : null}
      </View>
      <MoneyText
        value={account.balance}
        privacy={isPrivacyMode}
        style={[styles.amount, account.balance < 0 && { color: colors.expense }]}
      />
      <Ionicons name="chevron-forward" size={layout.iconSm} color={colors.textMuted} />
    </TouchableOpacity>
  );
};

// ─── Caixinha / meta ─────────────────────────────────────────────────────────

interface VaultCardProps {
  vault: SavingsGoal;
  /** Nome da conta vinculada, se houver */
  accountName?: string;
  isPrivacyMode: boolean;
  /** Aporte programado do mês, quando ligado */
  contribution?: ContributionStatus;
  /** Caixinha de despesa anual: quanto falta para a próxima cobrança */
  provision?: ProvisionPlan;
  onDeposit: () => void;
  onWithdraw: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export const VaultCard: React.FC<VaultCardProps> = ({
  vault,
  accountName,
  isPrivacyMode,
  contribution,
  provision,
  onDeposit,
  onWithdraw,
  onEdit,
  onDelete,
}) => {
  const hasTarget = vault.targetAmount > 0;
  const pct = hasTarget ? Math.min(100, (vault.currentAmount / vault.targetAmount) * 100) : 0;
  const done = hasTarget && vault.currentAmount >= vault.targetAmount;
  const details = [accountName, vault.yieldLabel, vault.targetDate ? `até ${formatDateOnlyBR(vault.targetDate)}` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card variant="default">
      <View style={styles.headerRow}>
        <View style={[styles.iconBubble, { backgroundColor: withAlpha(vault.color, 0.16) }]}>
          <Ionicons name={done ? 'trophy' : 'cube-outline'} size={layout.iconMd} color={vault.color} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.title} numberOfLines={1}>
            {vault.name}
          </Text>
          {details ? (
            <Text style={styles.caption} numberOfLines={1}>
              {details}
            </Text>
          ) : null}
        </View>
        <MoneyText value={vault.currentAmount} privacy={isPrivacyMode} style={styles.amount} />
      </View>
      {provision ? (
        <View style={styles.progress}>
          <ProgressBar
            progress={provision.target > 0 ? Math.min(100, (provision.saved / provision.target) * 100) : 100}
            color={provision.isCovered ? colors.income : vault.color}
            height={6}
          />
          <Text style={styles.caption}>
            {provision.isCovered ? (
              `Conta de ${formatMonthLongBR(provision.dueDate.slice(0, 7), provision.monthsLeft > 12)} garantida`
            ) : (
              <>
                Faltam <MoneyText value={provision.missing} privacy={isPrivacyMode} /> para a conta de{' '}
                {formatMonthLongBR(provision.dueDate.slice(0, 7), provision.monthsLeft > 12)}
              </>
            )}
          </Text>
        </View>
      ) : hasTarget ? (
        <View style={styles.progress}>
          <ProgressBar progress={pct} color={done ? colors.income : vault.color} height={6} />
          <Text style={styles.caption}>
            {done ? (
              'Meta atingida'
            ) : (
              <>
                {formatPercentage(pct, 2)} de <MoneyText value={vault.targetAmount} privacy={isPrivacyMode} /> · faltam{' '}
                <MoneyText value={vault.targetAmount - vault.currentAmount} privacy={isPrivacyMode} />
              </>
            )}
          </Text>
        </View>
      ) : null}
      {contribution ? (
        <View style={styles.contributionRow}>
          <Ionicons
            name={contribution.remaining > 0 ? 'repeat' : 'checkmark-circle'}
            size={layout.iconSm}
            color={contribution.isDue ? colors.warning : contribution.remaining > 0 ? colors.textSecondary : colors.income}
          />
          <Text style={[styles.caption, styles.flex]} numberOfLines={2}>
            {contribution.remaining > 0 ? (
              <>
                Este mês: <MoneyText value={contribution.contributed} privacy={isPrivacyMode} /> de{' '}
                <MoneyText value={contribution.planned} privacy={isPrivacyMode} />
                {contribution.isDue ? ' · já pode guardar' : ` · dia ${Number(contribution.dueDate.slice(8, 10))}`}
              </>
            ) : (
              'Valor do mês já guardado'
            )}
          </Text>
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button label="Guardar" variant="ghost" size="sm" icon="add" onPress={onDeposit} />
        <Button
          label="Resgatar"
          variant="ghost"
          size="sm"
          icon="remove"
          disabled={vault.currentAmount <= 0}
          onPress={onWithdraw}
        />
        <View style={styles.flex} />
        <IconButton icon="pencil" variant="ghost" color={colors.textSecondary} onPress={onEdit} accessibilityLabel={`Editar a caixinha ${vault.name}`} />
        <IconButton icon="trash-outline" variant="ghost" color={colors.danger} onPress={onDelete} accessibilityLabel={`Excluir a caixinha ${vault.name}`} />
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  hero: {
    ...typography.monetary.hero,
    color: colors.textPrimary,
    marginTop: spacing[2],
  },
  divider: {
    marginVertical: spacing[6],
  },
  metrics: {
    flexDirection: 'row',
    gap: spacing[6],
  },
  metric: {
    flex: 1,
  },
  metricValue: {
    ...typography.monetary.body,
    color: colors.textPrimary,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
  },
  iconBubble: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  amount: {
    ...typography.monetary.body,
    color: colors.textPrimary,
  },
  contributionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    marginTop: spacing[4],
  },
  progress: {
    gap: spacing[3],
    marginTop: spacing[6],
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginTop: spacing[5],
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    minHeight: layout.rowMinHeight,
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing[5],
  },
  rowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
});
