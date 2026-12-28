import React, { useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { CategoryBubble } from '../../components/analysis/CategoryBubble';
import { EventCard, eventStatusLabel } from '../../components/events/EventCard';
import { EventFormSheet } from '../../components/events/EventFormSheet';
import { RepeatUndoToast } from '../../components/RepeatUndoToast';
import { ScreenContainer } from '../../components/ScreenContainer';
import { TransactionActionModals } from '../../components/TransactionActionModals';
import { rowPosition, TransactionItem } from '../../components/TransactionItem';
import {
  Button,
  Card,
  ConfirmActionModal,
  EmptyState,
  IconButton,
  MoneyText,
  ScreenHeader,
  SectionHeader,
} from '../../components/ui';
import { errorMessage } from '../../components/wallet/sheetStyles';
import { useFinancial } from '../../context/FinancialContext';
import { eventTransactions, linkableTransactions, summarizeEvent } from '../../domain/events/events';
import { useSheet } from '../../hooks/useSheet';
import { useTransactionActions } from '../../hooks/useTransactionActions';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { fromCents } from '../../utils/currencyMath';
import { formatPercentage, formatPeriodShortBR, getTodayDateString } from '../../utils/formatters';
import { runWithPressLock } from '../../utils/pressLock';

/** Uma viagem ou evento: orçamento, categorias e os lançamentos dela. */
export default function EventScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isLoading, events, transactions, isPrivacyMode, linkEventTransactions, deleteEvent } = useFinancial();
  const actions = useTransactionActions();
  const sheet = useSheet<never>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const linkLock = useRef(false);
  const today = getTodayDateString();
  const event = events.find((e) => e.id === id) ?? null;

  const data = useMemo(() => {
    if (!event) return null;
    return {
      summary: summarizeEvent(event, transactions, today),
      list: eventTransactions(event.id, transactions).sort((a, b) => b.date.localeCompare(a.date)),
      linkable: linkableTransactions(event, transactions).length,
    };
  }, [event, transactions, today]);

  const link = () =>
    runWithPressLock(linkLock, async () => {
      if (!event) return;
      setBusy(true);
      try {
        await linkEventTransactions(event);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (err) {
        Alert.alert('Não foi possível juntar os gastos', errorMessage(err));
      } finally {
        setBusy(false);
      }
    });

  const remove = async () => {
    if (!event) return;
    setBusy(true);
    try {
      await deleteEvent(event.id);
      setConfirmDelete(false);
      router.back();
    } catch (err) {
      Alert.alert('Não foi possível excluir', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!event || !data) {
    return (
      <ScreenContainer>
        <ScreenHeader title="Viagem ou evento" onBack={() => router.back()} />
        {isLoading ? (
          <EmptyState variant="loading" title="Carregando" />
        ) : (
          <EmptyState icon="airplane-outline" title="Não encontrado" description="Esta viagem ou evento foi excluído." />
        )}
      </ScreenContainer>
    );
  }

  const { summary, list, linkable } = data;
  return (
    <ScreenContainer overlay={<RepeatUndoToast actions={actions} />}>
      <ScreenHeader
        title={event.name}
        subtitle={`${formatPeriodShortBR(event.startDate, event.endDate)} · ${eventStatusLabel(event, summary, today)}`}
        onBack={() => router.back()}
        right={<IconButton icon="create-outline" accessibilityLabel="Editar" onPress={() => sheet.open()} />}
      />
      <View style={styles.content}>
        <EventCard event={event} summary={summary} today={today} isPrivacyMode={isPrivacyMode} hideHeader />

        {linkable > 0 ? (
          <Card variant="default" style={styles.link}>
            <Text style={styles.text}>
              {linkable === 1
                ? 'Há 1 gasto destas datas fora deste total.'
                : `Há ${linkable} gastos destas datas fora deste total.`}
            </Text>
            <Text style={styles.caption}>Fixas ficam de fora. Depois dá para tirar um por um, tocando no lançamento.</Text>
            <Button
              label={linkable === 1 ? 'Juntar este gasto' : `Juntar os ${linkable} gastos`}
              icon="add-circle-outline"
              variant="secondary"
              size="sm"
              loading={busy && !confirmDelete}
              onPress={() => void link()}
            />
          </Card>
        ) : null}

        {summary.categories.length > 0 ? (
          <View>
            <SectionHeader title="Onde foi o dinheiro" />
            <Card variant="default">
              {summary.categories.map((c) => (
                <View key={c.id} style={styles.row}>
                  <CategoryBubble icon={c.icon} color={c.color} />
                  <Text style={[styles.text, styles.flex]} numberOfLines={1}>
                    {c.name}
                  </Text>
                  <Text style={styles.caption}>{formatPercentage((c.cents / summary.spentCents) * 100, 0)}</Text>
                  <MoneyText value={fromCents(c.cents)} privacy={isPrivacyMode} style={styles.value} />
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        <View>
          <SectionHeader title="Lançamentos" />
          {list.length > 0 ? (
            list.map((tx, index) => (
              <TransactionItem
                key={tx.id}
                transaction={tx}
                position={rowPosition(index, list.length)}
                {...actions.itemHandlers}
              />
            ))
          ) : (
            <Card variant="default">
              <EmptyState
                compact
                icon="receipt-outline"
                title="Nenhum gasto ainda"
                description="O que você lançar nestas datas entra sozinho. Passagem ou hotel pago antes: edite o lançamento e escolha esta viagem."
              />
            </Card>
          )}
        </View>
      </View>

      <EventFormSheet
        key={`event-${sheet.sheetKey}`}
        visible={sheet.visible}
        event={event}
        onClose={sheet.close}
        onRequestDelete={() => {
          sheet.close();
          setConfirmDelete(true);
        }}
      />
      <TransactionActionModals actions={actions} />
      <ConfirmActionModal
        visible={confirmDelete}
        variant="danger"
        title={`Excluir "${event.name}"?`}
        description="O orçamento e o agrupamento somem."
        accountingEffect="Os lançamentos continuam no Extrato e nenhum saldo muda."
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        isLoading={busy}
        onClose={() => setConfirmDelete(false)}
        onConfirm={remove}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { gap: layout.cardGap, paddingTop: spacing[6], paddingBottom: spacing[12] },
  flex: { flex: 1, minWidth: 0 },
  link: { gap: spacing[4], alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[6], minHeight: layout.rowMinHeight },
  text: { ...typography.text.body, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  value: { ...typography.monetary.body, color: colors.textPrimary },
});
