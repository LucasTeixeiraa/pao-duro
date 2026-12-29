import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { UpcomingBillsCard } from '../components/home/UpcomingBillsCard';
import { EmptyDaysStep, ReviewStep, UnusualStep, WeekSpendingCard } from '../components/review/WeeklyReviewCards';
import { ScreenContainer } from '../components/ScreenContainer';
import { SettingsRow } from '../components/settings/SettingsRow';
import { TransactionActionModals } from '../components/TransactionActionModals';
import { Button, Card, ScreenHeader, SectionHeader } from '../components/ui';
import { isWeb } from '../constants/platform';
import { useFinancial } from '../context/FinancialContext';
import { SETTING_KEYS } from '../db/repositories';
import { useBooleanSetting } from '../hooks/useBooleanSetting';
import { usePendingInboxCount } from '../hooks/useNotificationInbox';
import { useTransactionActions } from '../hooks/useTransactionActions';
import { useUpcomingBills } from '../hooks/useUpcomingBills';
import { useWeeklyReview } from '../hooks/useWeeklyReview';
import { colors } from '../theme/colors';
import { layout } from '../theme/spacing';
import { formatDateOnlyBR } from '../utils/formatters';

/** Revisão da semana: conferir em dois minutos o que ficou para trás e o que vem aí. */
export default function WeeklyReviewScreen() {
  const router = useRouter();
  const { isPrivacyMode, reloadAllData } = useFinancial();
  const { review, finish } = useWeeklyReview();
  const inboxCount = usePendingInboxCount();
  const bills = useUpcomingBills(7);
  const actions = useTransactionActions();
  const [enabled, setEnabled] = useBooleanSetting(SETTING_KEYS.weeklyReviewEnabled, true);

  const conclude = async () => {
    await finish();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  return (
    <ScreenContainer paddingHorizontal={layout.screenPadding} contentContainerStyle={styles.content}>
      <ScreenHeader
        title="Revisão da semana"
        subtitle={`${formatDateOnlyBR(review.start).slice(0, 5)} a ${formatDateOnlyBR(review.end).slice(0, 5)}`}
        onBack={() => router.back()}
      />

      <WeekSpendingCard key={review.end} review={review} isPrivacyMode={isPrivacyMode} />

      {isWeb ? null : (
        <ReviewStep
          done={inboxCount === 0}
          title={
            inboxCount === 0
              ? 'Nenhum aviso do banco parado'
              : inboxCount === 1
                ? '1 aviso do banco para lançar'
                : `${inboxCount} avisos do banco para lançar`
          }
          text={inboxCount === 0 ? 'A fila está vazia.' : 'Confira e lance com um toque.'}
          onPress={inboxCount > 0 ? () => router.push('/notification-inbox') : undefined}
        />
      )}
      <EmptyDaysStep
        emptyDays={review.emptyDays}
        onLaunch={(date) => router.push({ pathname: '/(tabs)', params: { date, t: String(Date.now()) } })}
      />
      <UnusualStep items={review.unusual} isPrivacyMode={isPrivacyMode} onOpen={actions.itemHandlers.onPress} />

      <View>
        <SectionHeader title="Próximos 7 dias" actionLabel="Calendário" onAction={() => router.push('/calendar')} />
        <UpcomingBillsCard
          bills={bills}
          isPrivacyMode={isPrivacyMode}
          onPressBill={(bill) => router.push(bill.kind === 'invoice' ? '/(tabs)/cards' : '/calendar')}
        />
      </View>

      <Button label="Concluir revisão" icon="checkmark" size="lg" fullWidth onPress={conclude} />
      <Card variant="default" padding="none">
        <SettingsRow
          icon="repeat-outline"
          color={colors.secondary}
          label="Sugerir toda semana"
          description="Aparece no Início de domingo a quarta"
          switchValue={enabled}
          onSwitchChange={setEnabled}
        />
      </Card>

      <TransactionActionModals actions={actions} onEditClosed={() => void reloadAllData()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 0, gap: layout.cardGap },
});
