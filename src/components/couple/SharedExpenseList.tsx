import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Transaction } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { formatDateOnlyBR, formatPercentage } from '../../utils/formatters';
import { Card, EmptyState, MoneyText } from '../ui';

interface SharedExpenseListProps {
  transactions: Transaction[];
  /** Percentual do mês, usado quando o lançamento não tem rateio próprio */
  monthMyPct: number;
  partnerName: string;
  isPrivacyMode: boolean;
  /** Casal com uma renda só: sem percentual, mostra de onde saiu o dinheiro */
  singleIncome?: boolean;
}

/** Despesas divididas do mês, com a parte de cada lançamento que cabe a você. */
export const SharedExpenseList: React.FC<SharedExpenseListProps> = ({
  transactions,
  monthMyPct,
  partnerName,
  isPrivacyMode,
  singleIncome = false,
}) => {
  if (transactions.length === 0) {
    return (
      <Card variant="default">
        <EmptyState
          compact
          icon="people-outline"
          title={singleIncome ? 'Nenhum gasto da casa neste mês' : 'Nenhuma despesa dividida neste mês'}
          description={
            singleIncome
              ? 'Todo gasto lançado com "Gasto da casa" ligado aparece aqui.'
              : 'Ao lançar uma despesa, ative "Dividir esta despesa" para ela entrar no acerto.'
          }
        />
      </Card>
    );
  }

  return (
    <Card variant="default" padding="none">
      {transactions.map((tx, index) => {
        const myPct = tx.customMyWeightPct ?? monthMyPct;
        const myShare = fromCents(Math.round((toCents(tx.amount) * myPct) / 100));
        return (
          <View key={tx.id} style={[styles.row, index > 0 && styles.rowDivider]}>
            <View style={[styles.icon, { backgroundColor: withAlpha(tx.categoryColor || colors.couple, 0.16) }]}>
              <MaterialIcons
                name={tx.categoryIcon as React.ComponentProps<typeof MaterialIcons>['name']}
                size={layout.iconSm}
                color={tx.categoryColor || colors.couple}
              />
            </View>
            <View style={styles.texts}>
              <Text style={styles.title} numberOfLines={1}>
                {tx.title}
              </Text>
              <Text style={styles.caption} numberOfLines={1}>
                {formatDateOnlyBR(tx.date)} · pago por {tx.paidBy === 'partner' ? partnerName : 'você'}
              </Text>
              {tx.houseFunding === 'received' ? (
                <Text style={[styles.caption, { color: colors.coupleLight }]} numberOfLines={1}>
                  Com dinheiro já recebido
                </Text>
              ) : tx.houseFunding ? null : (
                <Text style={[styles.caption, { color: colors.coupleLight }]} numberOfLines={1}>
                  Sua parte <MoneyText value={myShare} privacy={isPrivacyMode} /> ({formatPercentage(myPct, 2)})
                </Text>
              )}
            </View>
            <MoneyText value={tx.amount} privacy={isPrivacyMode} style={styles.amount} />
          </View>
        );
      })}
    </Card>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing[5],
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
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
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  amount: {
    ...typography.monetary.body,
    color: colors.textPrimary,
  },
});
