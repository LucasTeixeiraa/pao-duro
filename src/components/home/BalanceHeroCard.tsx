import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { fromCents, toCents } from '../../utils/currencyMath';
import { formatCurrency, maskValue } from '../../utils/formatters';
import { Card, CardDivider, MoneyText, SegmentedControl } from '../ui';
import { HomeHelpButton } from './HomeToolbar';

type CostMode = 'cash' | 'real_cost';

const COST_MODES = [
  { key: 'cash', label: 'Tudo' },
  { key: 'real_cost', label: 'Minha parte', color: colors.coupleLight },
] as const;

interface BalanceHeroCardProps {
  totalBalance: number;
  vaultTotal: number;
  openInvoices: number;
  /** Faturas a pagar; quando informado, o saldo exibido já vem descontado delas */
  invoiceDebt?: number;
  income: number;
  expense: number;
  periodLabel: string;
  isPrivacyMode: boolean;
  /** Só com conta compartilhada ativa: alterna entre o gasto total e a sua parte no rateio */
  showCostMode: boolean;
  costMode: CostMode;
  onChangeCostMode: (mode: CostMode) => void;
}

/** Cartão principal do Início: saldo total, caixinhas, faturas e o resumo do período. */
export const BalanceHeroCard: React.FC<BalanceHeroCardProps> = ({
  totalBalance,
  vaultTotal,
  openInvoices,
  invoiceDebt,
  income,
  expense,
  periodLabel,
  isPrivacyMode,
  showCostMode,
  costMode,
  onChangeCostMode,
}) => {
  const money = (value: number) => maskValue(formatCurrency(value), isPrivacyMode);
  const onlyMyShare = showCostMode && costMode === 'real_cost';
  const discounted = invoiceDebt !== undefined;
  const shownBalance = discounted
    ? fromCents(toCents(totalBalance) - toCents(invoiceDebt))
    : totalBalance;

  return (
    <Card variant="highlight" accent={colors.primary}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{discounted ? 'Saldo livre (já sem as faturas)' : 'Saldo total em contas'}</Text>
        <HomeHelpButton />
      </View>
      <MoneyText
        value={shownBalance}
        privacy={isPrivacyMode}
        style={[styles.balance, shownBalance < 0 && { color: colors.expense }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        accessibilityLabel={`${discounted ? 'Saldo livre' : 'Saldo total em contas'}: ${money(shownBalance)}`}
      />
      {discounted ? (
        <Text style={styles.breakdown} numberOfLines={1}>
          Em contas <MoneyText value={totalBalance} privacy={isPrivacyMode} /> · Faturas a pagar{' '}
          <MoneyText value={invoiceDebt} privacy={isPrivacyMode} />
        </Text>
      ) : null}

      <View style={styles.pills}>
        <View style={[styles.pill, { backgroundColor: colors.vaultSoft }]}>
          <Ionicons name="cube-outline" size={14} color={colors.vault} />
          <Text style={[styles.pillText, { color: colors.vaultLight }]} numberOfLines={1}>
            Caixinhas <MoneyText value={vaultTotal} privacy={isPrivacyMode} />
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: colors.secondarySoft }]}>
          <Ionicons name="card-outline" size={14} color={colors.secondary} />
          <Text style={[styles.pillText, { color: colors.secondaryLight }]} numberOfLines={1}>
            No crédito <MoneyText value={openInvoices} privacy={isPrivacyMode} />
          </Text>
        </View>
      </View>

      <CardDivider style={styles.divider} />

      <View style={styles.periodRow}>
        <Text style={styles.periodLabel} numberOfLines={1}>
          {periodLabel}
        </Text>
        {showCostMode ? (
          <SegmentedControl
            options={COST_MODES}
            value={costMode}
            onChange={onChangeCostMode}
            style={styles.costMode}
            accessibilityLabel="Ver despesas totais ou só a sua parte"
          />
        ) : null}
      </View>

      <View style={styles.metrics}>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>Receitas</Text>
          <MoneyText
            value={income}
            privacy={isPrivacyMode}
            style={[styles.metricValue, { color: colors.income }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          />
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricLabel}>{onlyMyShare ? 'Despesas (minha parte)' : 'Despesas'}</Text>
          <MoneyText
            value={expense}
            privacy={isPrivacyMode}
            style={[styles.metricValue, { color: colors.expense }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          />
        </View>
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  balance: {
    ...typography.monetary.hero,
    color: colors.textPrimary,
    marginTop: spacing[2],
  },
  breakdown: {
    ...typography.text.caption,
    color: colors.textMuted,
    marginTop: spacing[1],
    fontVariant: ['tabular-nums'],
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
    marginTop: spacing[6],
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[3],
    borderRadius: radius.full,
  },
  pillText: {
    ...typography.text.caption,
    fontWeight: typography.weight.bold,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    marginVertical: spacing[6],
  },
  periodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[6],
  },
  periodLabel: {
    ...typography.text.overline,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  costMode: {
    width: 190,
  },
  metrics: {
    flexDirection: 'row',
    gap: spacing[8],
    marginTop: spacing[6],
  },
  metric: {
    flex: 1,
  },
  metricLabel: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  metricValue: {
    ...typography.monetary.subtitle,
  },
});
