import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { MonthChecklist } from '../components/monthClose/MonthChecklist';
import { MonthCloseSummaryCard } from '../components/monthClose/MonthCloseSummaryCard';
import { MonthNotice } from '../components/monthClose/MonthNotice';
import { MonthScopeStep } from '../components/monthClose/MonthScopeStep';
import { ScreenContainer } from '../components/ScreenContainer';
import { Button, ConfirmActionModal, EmptyState, ScreenHeader } from '../components/ui';
import { errorMessage } from '../components/wallet/sheetStyles';
import { useFinancial } from '../context/FinancialContext';
import { resolveMonthToOffer } from '../domain/closures';
import { useMonthClose } from '../hooks/useMonthClose';
import { colors } from '../theme/colors';
import { layout, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { formatDateOnlyBR, formatMonthYearBR, getTodayDateString } from '../utils/formatters';

const STEPS = ['Escopo', 'Prévia', 'Confirmação'] as const;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const shiftMonth = (monthKey: string, delta: number): string => {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

const localDayOf = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Fechamento guiado do mês em 3 etapas: escolher o mês, conferir a prévia com o
 * checklist acionável e confirmar (ou ver o resumo e desfazer um mês já fechado).
 */
export default function MonthCloseScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ month?: string }>();
  const { isPrivacyMode, closures } = useFinancial();
  const today = getTodayDateString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  const [monthKey, setMonthKey] = useState(() => {
    if (params.month && MONTH_RE.test(params.month) && params.month <= currentMonth) return params.month;
    const closedMonths = closures
      .filter((c) => c.kind === 'month_close' && c.status === 'confirmed')
      .map((c) => c.periodStart.slice(0, 7));
    return resolveMonthToOffer({ setting: 'last_business_day', today, closedMonths }) ?? currentMonth;
  });
  const [step, setStep] = useState(0);
  const [justClosed, setJustClosed] = useState(false);
  // Aviso no tema do app depois de desfazer (no lugar do Alert nativo branco)
  const [justReverted, setJustReverted] = useState(false);
  const [revertVisible, setRevertVisible] = useState(false);
  const m = useMonthClose(monthKey);

  const months = useMemo(() => Array.from({ length: 6 }, (_, i) => shiftMonth(currentMonth, -i)), [currentMonth]);
  const monthLabel = formatMonthYearBR(monthKey);
  const pendingSteps = m.preview?.steps.filter((s) => s.status === 'pending').length ?? 0;
  const closedSummary = m.existing?.snapshot?.monthClose ?? m.preview?.summary ?? null;

  const changeMonth = (next: string) => {
    setMonthKey(next);
    setJustClosed(false);
    setJustReverted(false);
  };

  const handleClose = async () => {
    try {
      await m.confirm();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setJustClosed(true);
      setJustReverted(false);
    } catch (err) {
      Alert.alert('Não foi possível fechar o mês', errorMessage(err));
    }
  };

  const handleRevert = async () => {
    try {
      await m.revert();
      setRevertVisible(false);
      setJustClosed(false);
      setJustReverted(true);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setRevertVisible(false);
      Alert.alert('Não foi possível desfazer', errorMessage(err));
    }
  };

  const renderConfirmation = () => {
    if (m.existing && closedSummary) {
      return (
        <>
          {justClosed ? (
            <MonthNotice
              tone="success"
              title={`${monthLabel} fechado`}
              text="Os lançamentos do mês ficaram marcados. Se editar algum depois, o app avisa que o mês já foi fechado."
            />
          ) : null}
          <MonthCloseSummaryCard summary={closedSummary} isPrivacyMode={isPrivacyMode} overline="Mês fechado" />
          <Text style={styles.caption}>
            Fechado em {formatDateOnlyBR(localDayOf(m.existing.confirmedAt ?? m.existing.createdAt))} ·{' '}
            {m.existing.itemCount} {m.existing.itemCount === 1 ? 'lançamento marcado' : 'lançamentos marcados'}
          </Text>
          {m.canRevert ? (
            <Button label="Desfazer fechamento" variant="ghost" icon="arrow-undo" onPress={() => setRevertVisible(true)} />
          ) : (
            <Text style={styles.caption}>Para desfazer, desfaça antes o fechamento mais recente.</Text>
          )}
        </>
      );
    }
    if (!m.preview) return null;
    return (
      <>
        {justReverted ? (
          <MonthNotice
            tone="info"
            title="Fechamento desfeito"
            text={`${monthLabel} voltou a ficar aberto. Dá para fechar de novo quando quiser.`}
          />
        ) : null}
        <MonthCloseSummaryCard summary={m.preview.summary} isPrivacyMode={isPrivacyMode} overline="Resumo" />
        {pendingSteps > 0 ? (
          <MonthNotice
            tone="warning"
            text={`${pendingSteps} ${pendingSteps === 1 ? 'item do checklist ficou pendente' : 'itens do checklist ficaram pendentes'}. Dá para fechar mesmo assim.`}
          />
        ) : (
          <MonthNotice tone="success" text="Checklist completo." />
        )}
        <MonthNotice
          tone="info"
          text="Os lançamentos do mês ficam marcados como fechados. Você ainda pode editá-los; o app só avisa que o mês foi fechado. Dá para desfazer depois."
        />
      </>
    );
  };

  return (
    <ScreenContainer scrollable={false} paddingHorizontal={0} contentContainerStyle={styles.container}>
      <View style={styles.pad}>
        <ScreenHeader title="Fechar o mês" subtitle={monthLabel} onBack={() => router.back()} />
        <View style={styles.stepper} accessibilityLabel={`Etapa ${step + 1} de 3: ${STEPS[step]}`}>
          {STEPS.map((label, i) => (
            <View key={label} style={styles.stepItem}>
              <View style={[styles.stepBar, i <= step && styles.stepBarOn]} />
              <Text style={[styles.stepLabel, i === step && styles.stepLabelOn]}>{label}</Text>
            </View>
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.pad, styles.content]} showsVerticalScrollIndicator={false}>
        {step === 0 ? (
          <MonthScopeStep
            monthKey={monthKey}
            onChange={changeMonth}
            months={months}
            closedMonths={m.closedMonths}
            closeDate={m.closeDate}
            setting={m.setting}
            today={today}
          />
        ) : m.loadError ? (
          <EmptyState
            variant="error"
            title="Não foi possível carregar o mês"
            description="Os lançamentos deste mês não foram lidos. Nada foi alterado."
            actionLabel="Tentar de novo"
            onAction={m.retryLoad}
          />
        ) : m.isLoading || !m.preview ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.income} />
          </View>
        ) : step === 1 ? (
          <>
            <MonthCloseSummaryCard summary={m.preview.summary} isPrivacyMode={isPrivacyMode} overline="Prévia" />
            <Text style={styles.section}>Checklist do fechamento</Text>
            <MonthChecklist
              steps={m.preview.steps}
              checklist={m.checklist}
              onMark={m.markStep}
              pendingFixed={m.pendingFixed}
              invoicesToPay={m.invoicesToPay}
              coupleOpenItems={m.coupleOpenItems}
              result={m.preview.summary.result}
              backupConnected={m.backup.connected}
              isPrivacyMode={isPrivacyMode}
            />
          </>
        ) : (
          renderConfirmation()
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing[6] }]}>
        {step > 0 ? (
          <View style={styles.footerBack}>
            <Button label="Voltar" variant="secondary" fullWidth onPress={() => setStep(step - 1)} />
          </View>
        ) : null}
        <View style={styles.footerBtn}>
          {step < 2 ? (
            <Button
              label="Continuar"
              icon="arrow-forward"
              fullWidth
              disabled={step === 1 && !m.preview}
              onPress={() => setStep(step + 1)}
            />
          ) : m.existing ? (
            <Button label="Concluir" icon="checkmark" fullWidth onPress={() => router.back()} />
          ) : (
            <Button
              label={`Fechar ${monthLabel.split(' ')[0].toLowerCase()}`}
              icon="lock-closed"
              fullWidth
              loading={m.isBusy}
              disabled={!m.preview}
              onPress={() => void handleClose()}
            />
          )}
        </View>
      </View>

      <ConfirmActionModal
        visible={revertVisible}
        onClose={() => setRevertVisible(false)}
        onConfirm={handleRevert}
        title={`Desfazer o fechamento de ${monthLabel}?`}
        description="O mês volta a ficar aberto e pode ser fechado de novo."
        accountingEffect="Nenhum saldo muda: só a marca de mês fechado sai dos lançamentos."
        confirmLabel="Desfazer fechamento"
        icon="arrow-undo"
        variant="warning"
        isLoading={m.isBusy}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: 0,
    paddingBottom: 0,
  },
  pad: {
    paddingHorizontal: spacing[10],
  },
  content: {
    gap: layout.cardGap,
    paddingBottom: spacing[12],
  },
  stepper: {
    flexDirection: 'row',
    gap: spacing[4],
    marginBottom: spacing[8],
  },
  stepItem: {
    flex: 1,
    gap: spacing[2],
  },
  stepBar: {
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.borderLight,
  },
  stepBarOn: {
    backgroundColor: colors.income,
  },
  stepLabel: {
    ...typography.text.caption,
    color: colors.textMuted,
  },
  stepLabelOn: {
    color: colors.textPrimary,
  },
  section: {
    ...typography.text.bodyStrong,
    color: colors.textSecondary,
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  loading: {
    paddingVertical: spacing[16],
    alignItems: 'center',
  },
  footer: {
    flexDirection: 'row',
    gap: spacing[6],
    paddingHorizontal: spacing[10],
    paddingTop: spacing[6],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
    backgroundColor: colors.background,
  },
  // O botão principal fica com o espaço que sobra: "Fechar novembro" não corta
  footerBack: {
    minWidth: 112,
  },
  footerBtn: {
    flex: 1,
  },
});
