import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { UpcomingBill } from '../../hooks/useUpcomingBills';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatCurrency, maskValue } from '../../utils/formatters';
import { Card, EmptyState, MoneyText } from '../ui';
import { LaunchFixedButton } from '../launch/FixedLaunchSheet';

interface UpcomingBillsCardProps {
  bills: UpcomingBill[];
  isPrivacyMode: boolean;
  /** Máximo de linhas exibidas (padrão 4) */
  maxItems?: number;
  onPressBill: (bill: UpcomingBill) => void;
}

function dueLabel(bill: UpcomingBill): { text: string; color: string } {
  const { daysUntil, dueDate } = bill;
  if (daysUntil < 0) return { text: `Atrasada ${-daysUntil} d`, color: colors.danger };
  if (daysUntil === 0) return { text: 'Vence hoje', color: colors.warning };
  if (daysUntil === 1) return { text: 'Vence amanhã', color: colors.warning };
  if (daysUntil <= 7) return { text: `Em ${daysUntil} dias`, color: colors.textSecondary };
  return { text: `Dia ${dueDate.slice(8)}/${dueDate.slice(5, 7)}`, color: colors.textSecondary };
}

/** Lista compacta das próximas contas fixas e faturas de cartão. */
export const UpcomingBillsCard: React.FC<UpcomingBillsCardProps> = ({
  bills,
  isPrivacyMode,
  maxItems = 4,
  onPressBill,
}) => {
  if (bills.length === 0) {
    return (
      <Card variant="default">
        <EmptyState
          compact
          icon="checkmark-done-outline"
          title="Nada a pagar nos próximos 30 dias"
          description="Contas fixas e faturas em aberto aparecem aqui."
        />
      </Card>
    );
  }

  const visible = bills.slice(0, maxItems);
  const hidden = bills.length - visible.length;

  return (
    <Card variant="default" padding="none">
      {visible.map((bill, index) => {
        const due = dueLabel(bill);
        const amount = maskValue(formatCurrency(bill.amount), isPrivacyMode);
        return (
          <TouchableOpacity
            key={bill.id}
            style={[styles.row, index > 0 && styles.rowDivider]}
            onPress={() => onPressBill(bill)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`${bill.title}, ${amount}, ${due.text}`}
          >
            <View style={[styles.icon, { backgroundColor: withAlpha(bill.color, 0.16) }]}>
              <Ionicons
                name={bill.kind === 'invoice' ? 'card' : 'repeat'}
                size={layout.iconMd}
                color={bill.color}
              />
            </View>
            <View style={styles.texts}>
              <Text style={styles.title} numberOfLines={1}>
                {bill.title}
              </Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {bill.subtitle}
              </Text>
            </View>
            <View style={styles.right}>
              <MoneyText value={bill.amount} privacy={isPrivacyMode} style={styles.amount} />
              <Text style={[styles.due, { color: due.color }]}>{due.text}</Text>
            </View>
            {bill.fixedExpenseId ? (
              <LaunchFixedButton fixedExpenseId={bill.fixedExpenseId} dueDate={bill.dueDate} title={bill.title} />
            ) : null}
          </TouchableOpacity>
        );
      })}
      {hidden > 0 ? (
        <Text style={styles.more}>
          + {hidden} {hidden === 1 ? 'outra conta' : 'outras contas'} no calendário
        </Text>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    minHeight: layout.rowMinHeight,
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing[5],
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  right: {
    alignItems: 'flex-end',
  },
  amount: {
    ...typography.monetary.body,
    color: colors.textPrimary,
  },
  due: {
    ...typography.text.caption,
  },
  more: {
    ...typography.text.caption,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing[5],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
});
