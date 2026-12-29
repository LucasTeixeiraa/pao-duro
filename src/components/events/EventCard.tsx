import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { EventSummary, SpendingEvent } from '../../domain/events/events';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { fromCents } from '../../utils/currencyMath';
import { formatPeriodShortBR } from '../../utils/formatters';
import { Card, MoneyText, ProgressBar } from '../ui';

/** Verde até 80%, amarelo até 100% e vermelho depois: o mesmo critério dos tetos do mês. */
const barColor = (usedPct: number) =>
  usedPct > 100 ? colors.expense : usedPct >= 80 ? colors.warning : colors.primary;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Começa em 3 dias", "Faltam 5 dias"… */
export function eventStatusLabel(event: SpendingEvent, summary: EventSummary, today: string): string {
  if (summary.status === 'finished') return 'Encerrado';
  if (summary.status === 'active') {
    return summary.daysLeft === 1 ? 'Último dia' : `Faltam ${summary.daysLeft} dias`;
  }
  const [y, m, d] = today.split('-').map(Number);
  const [sy, sm, sd] = event.startDate.split('-').map(Number);
  const days = Math.round((Date.UTC(sy, sm - 1, sd) - Date.UTC(y, m - 1, d)) / 86_400_000);
  return days === 1 ? 'Começa amanhã' : `Começa em ${days} dias`;
}

interface EventCardProps {
  event: SpendingEvent;
  summary: EventSummary;
  today: string;
  isPrivacyMode: boolean;
  /** Tela do próprio evento: o nome e as datas já estão no cabeçalho */
  hideHeader?: boolean;
  onPress?: () => void;
}

/** Quanto já foi gasto na viagem ou no evento e, com orçamento, quanto resta. */
export const EventCard: React.FC<EventCardProps> = ({ event, summary, today, isPrivacyMode, hideHeader = false, onPress }) => {
  const { spentCents, remainingCents, perDayCents, daysLeft } = summary;
  const over = remainingCents !== null && remainingCents < 0;
  const budgetCents = remainingCents === null ? 0 : remainingCents + spentCents;
  const usedPct = budgetCents > 0 ? (spentCents / budgetCents) * 100 : 0;
  const money = (cents: number) => <MoneyText value={fromCents(cents)} privacy={isPrivacyMode} />;

  return (
    <Card
      variant={summary.status === 'active' ? 'highlight' : 'default'}
      accent={event.color}
      onPress={onPress}
      accessibilityLabel={onPress ? `Abrir ${event.name}` : undefined}
    >
      {hideHeader ? null : (
        <View style={styles.header}>
          <View style={[styles.icon, { backgroundColor: withAlpha(event.color, 0.16) }]}>
            <Ionicons name="airplane-outline" size={layout.iconMd} color={event.color} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.title} numberOfLines={1}>
              {event.name}
            </Text>
            <Text style={styles.caption}>
              {formatPeriodShortBR(event.startDate, event.endDate)} · {eventStatusLabel(event, summary, today)}
            </Text>
          </View>
          {onPress ? <Ionicons name="chevron-forward" size={layout.iconSm} color={colors.textMuted} /> : null}
        </View>
      )}

      <Text
        style={[styles.headline, !hideHeader && styles.headlineGap, over && { color: colors.expense }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {remainingCents === null ? (
          <>{money(spentCents)} gastos</>
        ) : (
          <>
            {over ? 'Passou ' : summary.status === 'finished' ? 'Sobraram ' : 'Restam '}
            {money(Math.abs(remainingCents))}
          </>
        )}
      </Text>
      {remainingCents !== null ? (
        <>
          <Text style={styles.caption}>
            {money(spentCents)} de {money(budgetCents)}
            {perDayCents !== null ? (
              <>
                {' · '}
                {money(perDayCents)} por dia
                {daysLeft > 1 ? ` por ${plural(daysLeft, 'dia', 'dias')}` : ''}
              </>
            ) : null}
          </Text>
          <View style={styles.bar}>
            <ProgressBar
              progress={Math.min(100, usedPct)}
              color={barColor(usedPct)}
              trackColor={withAlpha(barColor(usedPct), 0.18)}
            />
          </View>
        </>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing[6] },
  icon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  headline: { ...typography.monetary.title, color: colors.textPrimary },
  headlineGap: { marginTop: spacing[5] },
  bar: { marginTop: spacing[5] },
});
