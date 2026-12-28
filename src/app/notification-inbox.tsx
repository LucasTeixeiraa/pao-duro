import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { isCaptureAvailable, isPermissionGranted } from '../../modules/notification-capture';
import { CapturePermissionGuide } from '../components/notifications/CapturePermissionGuide';
import { DiagnosticsSection } from '../components/notifications/DiagnosticsSection';
import { InboxItemRow } from '../components/notifications/InboxItemRow';
import { InboxItemSheet } from '../components/notifications/InboxItemSheet';
import { UndoBanner } from '../components/notifications/UndoBanner';
import { ScreenContainer } from '../components/ScreenContainer';
import { Button, Card, ConfirmActionModal, EmptyState, ScreenHeader } from '../components/ui';
import { useFinancial } from '../context/FinancialContext';
import { inboxItemState, readyIds } from '../domain/notifications/inboxView';
import type { InboxItem } from '../domain/notifications/types';
import { useNotificationInbox } from '../hooks/useNotificationInbox';
import { useSheet } from '../hooks/useSheet';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

/** Ajustes › Notificações do banco: a fila de avisos capturados, para lançar com 1 toque. */
export default function NotificationInboxScreen() {
  const router = useRouter();
  const { allCategories } = useFinancial();
  const inbox = useNotificationInbox();
  const sheet = useSheet<string>();
  const [granted, setGranted] = useState(isPermissionGranted());
  const [unselected, setUnselected] = useState<Set<string>>(new Set());
  const [toDismiss, setToDismiss] = useState<InboxItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A permissão muda fora do app: confere ao focar a tela e ao voltar das configurações
  useFocusEffect(useCallback(() => setGranted(isPermissionGranted()), []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setGranted(isPermissionGranted());
    });
    return () => sub.remove();
  }, []);

  const categoryNames = useMemo(() => new Map(allCategories.map((c) => [c.id, c.name])), [allCategories]);
  const ready = useMemo(() => readyIds(inbox.items), [inbox.items]);
  const selected = ready.filter((id) => !unselected.has(id));
  const sheetItem = inbox.items.find((i) => i.id === sheet.payload) ?? null;

  const toggle = (id: string) =>
    setUnselected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const guarded = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível concluir.');
    }
  };

  const approveSelected = () => guarded(() => inbox.approve(selected));

  const approveOne = async (item: InboxItem) => {
    await inbox.approve([item.id], { reviewed: inboxItemState(item) === 'revisar' });
    sheet.close();
  };

  const confirmDismiss = async () => {
    if (!toDismiss) return;
    await guarded(() => inbox.dismiss([toDismiss.id]));
    setToDismiss(null);
  };

  return (
    <ScreenContainer>
      <ScreenHeader title="Notificações do banco" subtitle="Captura" onBack={() => router.back()} />

      <View style={styles.content}>
        {!isCaptureAvailable ? (
          <EmptyState
            icon="notifications-off-outline"
            title="Indisponível nesta versão"
            description="A captura funciona no app Android instalado pelo APK, não no Expo Go."
          />
        ) : !granted ? (
          <CapturePermissionGuide />
        ) : null}

        {inbox.lastBatch ? (
          <UndoBanner
            count={inbox.lastBatch.count}
            onUndo={() => guarded(inbox.undo)}
            onClose={inbox.clearLastBatch}
          />
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {inbox.items.length === 0 ? (
          inbox.loading ? null : (
            <EmptyState
              icon="checkmark-done-outline"
              title="Nada na fila"
              description="Quando um banco avisar de uma compra, Pix ou entrada, ela aparece aqui para você lançar."
            />
          )
        ) : (
          <>
            <Text style={styles.intro}>
              Marque os prontos e lance de uma vez. Toque num aviso para completar, conferir a divisão ou tirar da fila.
            </Text>
            <Card variant="default" style={styles.list}>
              {inbox.items.map((item, index) => (
                <InboxItemRow
                  key={item.id}
                  item={item}
                  state={inboxItemState(item)}
                  categoryName={item.categoryId ? categoryNames.get(item.categoryId) : undefined}
                  selected={selected.includes(item.id)}
                  onToggle={() => toggle(item.id)}
                  onOpen={() => sheet.open(item.id)}
                  divider={index > 0}
                />
              ))}
            </Card>
            <Button
              label={selected.length > 0 ? `Lançar ${selected.length} selecionado(s)` : 'Nenhum pronto para lançar'}
              icon="checkmark-done"
              fullWidth
              disabled={selected.length === 0}
              onPress={approveSelected}
            />
          </>
        )}

        <DiagnosticsSection />
      </View>

      <InboxItemSheet
        key={`inbox-item-${sheet.sheetKey}`}
        visible={sheet.visible}
        item={sheetItem}
        state={sheetItem ? inboxItemState(sheetItem) : null}
        onClose={sheet.close}
        onSetCategory={inbox.setCategory}
        onSetLink={inbox.setLink}
        onSetPaymentMethod={inbox.setPaymentMethod}
        onSetShared={inbox.setShared}
        onApprove={approveOne}
        onDismiss={(item) => {
          sheet.close();
          setToDismiss(item);
        }}
      />

      <ConfirmActionModal
        visible={toDismiss !== null}
        onClose={() => setToDismiss(null)}
        onConfirm={confirmDismiss}
        title="Tirar da fila?"
        description="O aviso sai da fila sem virar lançamento."
        accountingEffect="Nenhum saldo muda."
        confirmLabel="Tirar da fila"
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing[7],
  },
  intro: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  list: {
    paddingVertical: 0,
  },
  error: {
    ...typography.text.caption,
    color: colors.expense,
  },
});
