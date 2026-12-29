import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReconcileResult } from '../../domain/reconciliation/reconcileStatement';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import type { Account, Transaction } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { Button, Card, CardDivider, MoneyText } from '../ui';

interface ReconcileCardProps {
  account: Account | null;
  result: ReconcileResult | null;
  onlyInApp: Transaction[];
  statementBalanceCents: number | null;
  onAdjustBalance: () => void;
}

const MAX_LISTED = 5;

const Row: React.FC<{ icon: React.ComponentProps<typeof Ionicons>['name']; color: string; label: string; count: number; hint?: string }> = ({
  icon,
  color,
  label,
  count,
  hint,
}) => (
  <View style={styles.row} accessibilityLabel={`${label}: ${count}`}>
    <Ionicons name={icon} size={20} color={color} />
    <View style={styles.rowText}>
      <Text style={styles.rowLabel}>{label}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
    <Text style={[styles.count, { color }]}>{count}</Text>
  </View>
);

/** Conferência do extrato com a conta: o que já está no app, o que falta e o que só o app tem. */
export const ReconcileCard: React.FC<ReconcileCardProps> = ({
  account,
  result,
  onlyInApp,
  statementBalanceCents,
  onAdjustBalance,
}) => {
  if (!account || !result) {
    return (
      <Card style={styles.card}>
        <Text style={styles.hint}>
          Para conferir o extrato com o app, escolha abaixo uma forma de pagamento ligada a uma conta.
        </Text>
      </Card>
    );
  }

  const appBalanceCents = toCents(account.balance);
  const balanceDiffers = statementBalanceCents != null && statementBalanceCents !== appBalanceCents;

  return (
    <Card style={styles.card}>
      <Text style={styles.overline}>Conferência com {account.name}</Text>
      <Row icon="checkmark-circle" color={colors.income} label="Já estão no app" count={result.matched.length} />
      <Row
        icon="add-circle"
        color={colors.primaryLight}
        label="Faltam no app"
        count={result.missing.length}
        hint="Só estes serão importados."
      />
      <Row
        icon="alert-circle"
        color={colors.warning}
        label="Só no app"
        count={onlyInApp.length}
        hint="Estão no app neste período, mas não no extrato: pode ser duplicado ou algo que o banco ainda não compensou."
      />
      {onlyInApp.slice(0, MAX_LISTED).map((tx) => (
        <View key={tx.id} style={styles.item}>
          <Text style={styles.itemTitle} numberOfLines={1}>
            {tx.date.slice(8, 10)}/{tx.date.slice(5, 7)} · {tx.title}
          </Text>
          <MoneyText value={Math.abs(tx.amount)} variant="caption" color={colors.textSecondary} />
        </View>
      ))}
      {onlyInApp.length > MAX_LISTED ? (
        <Text style={styles.hint}>e mais {onlyInApp.length - MAX_LISTED}.</Text>
      ) : null}

      {statementBalanceCents != null ? (
        <>
          <CardDivider />
          <View style={styles.item}>
            <Text style={styles.rowLabel}>Saldo no banco</Text>
            <MoneyText value={fromCents(statementBalanceCents)} variant="body" color={colors.textPrimary} />
          </View>
          <View style={styles.item}>
            <Text style={styles.rowLabel}>Saldo no app</Text>
            <MoneyText value={account.balance} variant="body" color={balanceDiffers ? colors.warning : colors.textPrimary} />
          </View>
          {balanceDiffers ? (
            <Button
              label="Ajustar saldo do app"
              icon="swap-vertical"
              variant="secondary"
              onPress={onAdjustBalance}
              fullWidth
            />
          ) : (
            <Text style={styles.hint}>Os saldos batem.</Text>
          )}
        </>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  card: { gap: spacing[6], marginBottom: spacing[8] },
  overline: { ...typography.text.overline, color: colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: 48 },
  rowText: { flex: 1 },
  rowLabel: { ...typography.text.bodyStrong, color: colors.textPrimary },
  hint: { ...typography.text.caption, color: colors.textSecondary },
  count: { ...typography.text.sectionTitle },
  item: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing[3] },
  itemTitle: { ...typography.text.caption, color: colors.textSecondary, flex: 1 },
});
