import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Account, CreditCard } from '../../types';
import { CardInvoiceState, InvoiceInfo, formatDayMonth } from '../../utils/billing';
import { formatPercentage, getTodayDateString } from '../../utils/formatters';
import { Button, Card, CardDivider, IconButton, MoneyText, ProgressBar } from '../ui';

interface CreditCardPanelProps {
  card: CreditCard;
  state: CardInvoiceState;
  /** Conta que paga a fatura, se vinculada */
  linkedAccount: Account | null;
  isPrivacyMode: boolean;
  onPay: (invoice: InvoiceInfo) => void;
  onEdit: () => void;
  onDelete: () => void;
}

/** Um cartão de crédito: limite, fatura fechada (a pagar) e fatura aberta. */
export const CreditCardPanel: React.FC<CreditCardPanelProps> = ({
  card,
  state,
  linkedAccount,
  isPrivacyMode,
  onPay,
  onEdit,
  onDelete,
}) => {
  const { closed, open } = state;
  const today = getTodayDateString();
  const closedOverdue = closed ? closed.cycle.dueDate < today : false;
  const toPay = (closed?.remaining ?? 0) || open.remaining;
  const covered = linkedAccount ? linkedAccount.balance >= toPay : null;
  const barColor =
    state.usedPct >= 90 ? colors.danger : state.usedPct >= 70 ? colors.warning : card.color;

  return (
    <Card variant="highlight" accent={card.color}>
      <View style={styles.headerRow}>
        <View style={[styles.iconBubble, { backgroundColor: withAlpha(card.color, 0.16) }]}>
          <Ionicons name="card" size={layout.iconMd} color={card.color} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.title} numberOfLines={1}>
            {card.name}
            {card.lastDigits ? ` •••• ${card.lastDigits}` : ''}
          </Text>
          <Text style={styles.caption}>
            Fecha dia {card.closingDay} · vence dia {card.dueDay}
          </Text>
        </View>
        <IconButton icon="pencil" variant="ghost" color={colors.textSecondary} onPress={onEdit} accessibilityLabel={`Editar o cartão ${card.name}`} />
        <IconButton icon="trash-outline" variant="ghost" color={colors.danger} onPress={onDelete} accessibilityLabel={`Excluir o cartão ${card.name}`} />
      </View>

      <View style={styles.limit}>
        <ProgressBar progress={state.usedPct} color={barColor} height={6} />
        <View style={styles.limitRow}>
          <Text style={styles.caption}>
            Usado <MoneyText value={state.limitUsed} privacy={isPrivacyMode} /> ({formatPercentage(state.usedPct, 2)})
          </Text>
          <Text style={styles.caption}>
            Disponível <MoneyText value={state.availableLimit} privacy={isPrivacyMode} />
          </Text>
        </View>
      </View>

      {closed ? (
        <>
          <CardDivider style={styles.divider} />
          <View style={styles.invoiceRow}>
            <View style={styles.flex}>
              <Text style={[styles.overline, { color: closedOverdue ? colors.danger : colors.warning }]}>
                {closedOverdue ? 'Fatura atrasada' : 'Fatura fechada'}
              </Text>
              <MoneyText value={closed.remaining} privacy={isPrivacyMode} style={styles.invoiceAmount} />
              <Text style={styles.caption}>
                {closed.cycle.cycleLabel} · vence {formatDayMonth(closed.cycle.dueDate)}
                {closed.paid > 0 ? (
                  <>
                    {' · já pago '}
                    <MoneyText value={closed.paid} privacy={isPrivacyMode} />
                  </>
                ) : null}
              </Text>
            </View>
            <Button label="Pagar" size="sm" icon="checkmark-circle-outline" onPress={() => onPay(closed)} />
          </View>
        </>
      ) : null}

      <CardDivider style={styles.divider} />
      <View style={styles.invoiceRow}>
        <View style={styles.flex}>
          <Text style={[styles.overline, { color: colors.secondaryLight }]}>Fatura aberta</Text>
          <MoneyText value={open.remaining} privacy={isPrivacyMode} style={styles.invoiceAmount} />
          <Text style={styles.caption}>
            {open.cycle.cycleLabel} · fecha {formatDayMonth(open.cycle.periodEnd)} · vence{' '}
            {formatDayMonth(open.cycle.dueDate)}
            {open.paid > 0 ? (
              <>
                {' · já pago '}
                <MoneyText value={open.paid} privacy={isPrivacyMode} />
              </>
            ) : null}
          </Text>
        </View>
        {open.remaining > 0 ? (
          <Button label="Antecipar" variant="secondary" size="sm" onPress={() => onPay(open)} />
        ) : null}
      </View>

      {state.futureTotal > 0 ? (
        <Text style={[styles.caption, styles.footnote]}>
          Parcelas em faturas futuras: <MoneyText value={state.futureTotal} privacy={isPrivacyMode} />
        </Text>
      ) : null}

      {linkedAccount && toPay > 0 ? (
        <View style={[styles.coverage, { backgroundColor: covered ? colors.incomeSoft : colors.dangerSoft }]}>
          <Ionicons
            name={covered ? 'shield-checkmark-outline' : 'alert-circle-outline'}
            size={layout.iconSm}
            color={covered ? colors.income : colors.danger}
          />
          <Text style={styles.coverageText} numberOfLines={2}>
            {covered ? (
              <>
                {linkedAccount.name} cobre a fatura (saldo <MoneyText value={linkedAccount.balance} privacy={isPrivacyMode} />).
              </>
            ) : (
              <>
                Faltam <MoneyText value={toPay - linkedAccount.balance} privacy={isPrivacyMode} /> em {linkedAccount.name} para pagar a fatura.
              </>
            )}
          </Text>
        </View>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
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
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  overline: {
    ...typography.text.overline,
  },
  limit: {
    gap: spacing[3],
    marginTop: spacing[6],
  },
  limitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing[4],
  },
  divider: {
    marginVertical: spacing[6],
  },
  invoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
  },
  invoiceAmount: {
    ...typography.monetary.subtitle,
    color: colors.textPrimary,
  },
  footnote: {
    marginTop: spacing[5],
  },
  coverage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    marginTop: spacing[6],
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    borderRadius: radius.md,
  },
  coverageText: {
    flex: 1,
    ...typography.text.caption,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
});
