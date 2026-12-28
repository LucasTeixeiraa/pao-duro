import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useFinancial } from '../../context/FinancialContext';
import { eventForDate, SpendingEvent, summarizeEvent } from '../../domain/events/events';
import { spacing } from '../../theme/spacing';
import { getTodayDateString } from '../../utils/formatters';
import { Card, EmptyState, SectionHeader } from '../ui';
import { EventCard } from './EventCard';

const EventSummaryCard: React.FC<{ event: SpendingEvent }> = ({ event }) => {
  const router = useRouter();
  const { transactions, isPrivacyMode } = useFinancial();
  const today = getTodayDateString();
  const summary = useMemo(() => summarizeEvent(event, transactions, today), [event, transactions, today]);
  return (
    <EventCard
      event={event}
      summary={summary}
      today={today}
      isPrivacyMode={isPrivacyMode}
      onPress={() => router.push({ pathname: '/events/[id]', params: { id: event.id } })}
    />
  );
};

/** Início: só durante a viagem ou o evento. */
export const HomeEventCard: React.FC = () => {
  const { events } = useFinancial();
  const active = eventForDate(events, getTodayDateString());
  return active ? <EventSummaryCard event={active} /> : null;
};

/** Planejar › Tetos e metas: o que está em curso ou o próximo; o resto fica na lista. */
export const PlanEventsSection: React.FC = () => {
  const router = useRouter();
  const { events } = useFinancial();
  const today = getTodayDateString();
  const shown =
    eventForDate(events, today) ??
    [...events].filter((e) => e.startDate > today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ??
    null;
  const openList = () => router.push('/events');
  return (
    <View style={styles.section}>
      <SectionHeader
        title="Viagens e eventos"
        actionLabel={events.length > 0 ? 'Ver todos' : 'Criar'}
        onAction={openList}
      />
      {shown ? (
        <EventSummaryCard event={shown} />
      ) : (
        <Card variant="default">
          <EmptyState
            compact
            icon="airplane-outline"
            title={events.length > 0 ? 'Nada marcado para agora' : 'Vai viajar ou fazer uma festa?'}
            description="Um orçamento só para isso: os gastos entram sozinhos pelas datas e não bagunçam as médias do mês."
          />
        </Card>
      )}
    </View>
  );
};

const styles = StyleSheet.create({ section: { gap: spacing[4] } });
