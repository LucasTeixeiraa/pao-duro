import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { EventCard } from '../../components/events/EventCard';
import { EventFormSheet } from '../../components/events/EventFormSheet';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Button, EmptyState, ScreenHeader } from '../../components/ui';
import { useFinancial } from '../../context/FinancialContext';
import { summarizeEvent } from '../../domain/events/events';
import { useSheet } from '../../hooks/useSheet';
import { layout, spacing } from '../../theme/spacing';
import { getTodayDateString } from '../../utils/formatters';

const ORDER = { active: 0, upcoming: 1, finished: 2 } as const;

/** Planejar › Viagens e eventos: em curso, próximos e encerrados. */
export default function EventsScreen() {
  const router = useRouter();
  const { isLoading, events, transactions, isPrivacyMode } = useFinancial();
  const sheet = useSheet<never>();
  const today = getTodayDateString();

  const rows = useMemo(
    () =>
      events
        .map((event) => ({ event, summary: summarizeEvent(event, transactions, today) }))
        .sort((a, b) => ORDER[a.summary.status] - ORDER[b.summary.status]),
    [events, transactions, today]
  );
  const open = (id: string) => router.push({ pathname: '/events/[id]', params: { id } });

  return (
    <ScreenContainer>
      <ScreenHeader title="Viagens e eventos" subtitle="Orçamentos separados do mês" onBack={() => router.back()} />
      {isLoading ? (
        <EmptyState variant="loading" title="Carregando" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="airplane-outline"
          title="Nenhuma viagem ou evento"
          description="Dê um nome, as datas e, se quiser, um orçamento. O que você lançar nesses dias entra sozinho."
          actionLabel="Criar"
          onAction={() => sheet.open()}
        />
      ) : (
        <View style={styles.content}>
          {rows.map(({ event, summary }) => (
            <EventCard
              key={event.id}
              event={event}
              summary={summary}
              today={today}
              isPrivacyMode={isPrivacyMode}
              onPress={() => open(event.id)}
            />
          ))}
          <Button label="Nova viagem ou evento" icon="add" variant="secondary" fullWidth onPress={() => sheet.open()} />
        </View>
      )}
      <EventFormSheet
        key={`event-${sheet.sheetKey}`}
        visible={sheet.visible}
        event={null}
        onClose={sheet.close}
        onSaved={(event) => open(event.id)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { gap: layout.cardGap, paddingTop: spacing[6], paddingBottom: spacing[12] },
});
