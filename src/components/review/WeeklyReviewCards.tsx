import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { UnusualExpense, WeeklyReview } from '../../domain/review/weeklyReview';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import type { Transaction } from '../../types';
import { fromCents } from '../../utils/currencyMath';
import { formatDateOnlyBR } from '../../utils/formatters';
import { ColumnChart } from '../analysis/ColumnChart';
import { rowPosition, TransactionItem } from '../TransactionItem';
import { Card, Chip, MoneyText } from '../ui';

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const WEEKDAYS_LONG = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

/** Quanto foi gasto na semana, por dia, e perto da média das semanas anteriores. */
export const WeekSpendingCard: React.FC<{ review: WeeklyReview; isPrivacyMode: boolean }> = ({
  review,
  isPrivacyMode,
}) => {
  const biggest = review.days.reduce((a, b) => (b.cents > a.cents ? b : a));
  const [selected, setSelected] = useState(biggest.date);
  const index = review.days.findIndex((d) => d.date === selected);
  const day = review.days[index];
  const diff = review.averageCents === null ? null : review.totalCents - review.averageCents;

  return (
    <Card variant="default" style={styles.card}>
      <View>
        <Text style={styles.caption}>Você gastou na semana</Text>
        <MoneyText value={fromCents(review.totalCents)} variant="title" color={colors.textPrimary} privacy={isPrivacyMode} />
        {diff === null ? null : (
          <Text style={[styles.caption, { color: diff > 0 ? colors.warning : colors.income }]}>
            {diff === 0 ? (
              'Igual à sua média'
            ) : (
              <>
                <MoneyText value={fromCents(Math.abs(diff))} privacy={isPrivacyMode} />
                {diff > 0 ? ' acima da sua média' : ' abaixo da sua média'}
              </>
            )}
          </Text>
        )}
      </View>
      <ColumnChart
        columns={review.days.map((d, i) => ({
          key: d.date,
          label: WEEKDAYS[i],
          value: fromCents(d.cents),
          description: isPrivacyMode ? WEEKDAYS_LONG[i] : `${WEEKDAYS_LONG[i]}: ${fromCents(d.cents)} reais`,
        }))}
        selectedKey={selected}
        onSelect={setSelected}
      />
      <Text style={styles.caption}>
        {WEEKDAYS_LONG[index][0].toUpperCase() + WEEKDAYS_LONG[index].slice(1)}, {formatDateOnlyBR(day.date).slice(0, 5)}:{' '}
        <MoneyText value={fromCents(day.cents)} privacy={isPrivacyMode} />
      </Text>
    </Card>
  );
};

/** Um item a conferir: feito (marcado) ou com o que falta fazer. */
export const ReviewStep: React.FC<{
  done: boolean;
  title: string;
  text: string;
  onPress?: () => void;
  children?: React.ReactNode;
}> = ({ done, title, text, onPress, children }) => (
  <Card variant="default" onPress={onPress}>
    <View style={styles.row}>
      <Ionicons
        name={done ? 'checkmark-circle' : 'ellipse-outline'}
        size={layout.iconLg}
        color={done ? colors.income : colors.warning}
      />
      <View style={styles.flex}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.caption}>{text}</Text>
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={layout.iconSm} color={colors.textMuted} /> : null}
    </View>
    {children}
  </Card>
);

export const EmptyDaysStep: React.FC<{ emptyDays: string[]; onLaunch: (date: string) => void }> = ({
  emptyDays,
  onLaunch,
}) => (
  <ReviewStep
    done={emptyDays.length === 0}
    title={
      emptyDays.length === 0
        ? 'Todos os dias têm lançamento'
        : emptyDays.length === 1
          ? '1 dia sem lançamento'
          : `${emptyDays.length} dias sem lançamento`
    }
    text={emptyDays.length === 0 ? 'Semana completa.' : 'Lembrou de algum gasto? Toque no dia para lançar.'}
  >
    {emptyDays.length > 0 ? (
      <View style={styles.chips}>
        {emptyDays.map((date) => {
          const [y, m, d] = date.split('-').map(Number);
          const weekday = WEEKDAYS[(new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7];
          return <Chip key={date} label={`${weekday} ${date.slice(8)}/${date.slice(5, 7)}`} onPress={() => onLaunch(date)} />;
        })}
      </View>
    ) : null}
  </ReviewStep>
);

interface UnusualStepProps {
  items: UnusualExpense[];
  isPrivacyMode: boolean;
  onOpen: (tx: Transaction) => void;
}

export const UnusualStep: React.FC<UnusualStepProps> = ({ items, isPrivacyMode, onOpen }) => (
  <ReviewStep
    done={items.length === 0}
    title={
      items.length === 0
        ? 'Nada fora do seu normal'
        : items.length === 1
          ? '1 gasto para conferir'
          : `${items.length} gastos para conferir`
    }
    text={items.length === 0 ? 'Nenhum gasto fugiu do costume.' : 'Toque para corrigir ou excluir, se for engano.'}
  >
    {items.length > 0 ? (
      <View style={styles.list}>
        {items.map(({ transaction, reason, typicalCents }, index) => (
          <TouchableOpacity key={transaction.id} activeOpacity={0.8} onPress={() => onOpen(transaction)}>
            <TransactionItem transaction={transaction} position={rowPosition(index, items.length)} onPress={onOpen} />
            <View style={styles.reason}>
              <Ionicons
                name={reason === 'repeated' ? 'copy-outline' : 'trending-up'}
                size={14}
                color={colors.warning}
              />
              <Text style={styles.reasonText}>
                {reason === 'repeated' ? (
                  'Mesmo nome e valor de outro lançamento: foi lançado duas vezes?'
                ) : (
                  <>
                    Seu normal em {transaction.subcategory || transaction.categoryName} é{' '}
                    <MoneyText value={fromCents(typicalCents ?? 0)} privacy={isPrivacyMode} />
                  </>
                )}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
    ) : null}
  </ReviewStep>
);

const styles = StyleSheet.create({
  card: { gap: spacing[6] },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[6] },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4], marginTop: spacing[6] },
  list: { marginTop: spacing[6] },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    borderRadius: radius.md,
    backgroundColor: withAlpha(colors.warning, 0.1),
    marginBottom: spacing[4],
  },
  reasonText: { ...typography.text.caption, color: colors.textSecondary, flex: 1 },
});
