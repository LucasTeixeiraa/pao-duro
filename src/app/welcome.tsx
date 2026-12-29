import React, { useState } from 'react';
import { Alert, Animated, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ScreenContainer } from '../components/ScreenContainer';
import { Button, ScreenHeader } from '../components/ui';
import { errorMessage } from '../components/wallet/sheetStyles';
import {
  AccountsStep,
  HouseholdStep,
  NoticesStep,
  PaymentsStep,
  StartStep,
} from '../components/welcome/WelcomeSteps';
import { InstallStep, YourDataStep } from '../components/web/WebWelcomeSteps';
import { isWeb } from '../constants/platform';
import { useFirstRunForm } from '../hooks/useFirstRun';
import { useKeyboardAwareForm } from '../hooks/useKeyboardAwareForm';
import { InstallWay, useWebApp } from '../services/webApp';
import { colors } from '../theme/colors';
import { layout, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

const STEPS = [
  { key: 'start', title: 'Boas-vindas', text: '' },
  { key: 'house', title: 'Quem usa?', text: 'Dá para mudar depois em Ajustes.' },
  { key: 'accounts', title: 'Suas contas', text: 'Ligue as que você usa e diga quanto tem em cada uma hoje.' },
  {
    key: 'payments',
    title: 'De onde sai',
    text: 'Ao escolher a forma de pagamento, a conta já vem preenchida. Dá para trocar na hora.',
  },
  { key: 'notices', title: 'Avisos', text: 'Ligue só o que quiser.' },
] as const;
const INSTALL_STEP = {
  key: 'install',
  title: 'Instale antes de começar',
  text: 'No iPhone, o app instalado guarda os dados separado do navegador. Começando por ele, você não precisa levar nada depois.',
} as const;
const YOUR_DATA_STEP = {
  key: 'your-data',
  title: 'Seus dados',
  text: 'Ficam só neste navegador. Ninguém mais vê, e só você pode guardar uma cópia.',
} as const;

function stepsFor(install: InstallWay) {
  if (!isWeb) return STEPS;
  return [
    ...(install === 'apple' || install === 'inside-app' ? [INSTALL_STEP] : []),
    // O navegador não tem lembretes nem lê os avisos do banco
    ...STEPS.filter((s) => s.key !== 'notices'),
    YOUR_DATA_STEP,
  ];
}

/** Primeiro uso guiado: cinco passos curtos, gravados de uma vez no fim. */
export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const form = useFirstRunForm();
  const [index, setIndex] = useState(0);
  const { containerRef, scrollRef, onScroll, keyboardInsetAnim, scrollToFocused } = useKeyboardAwareForm();
  const { install } = useWebApp();
  // Os passos não mudam no meio do caminho, nem se a pessoa instalar
  const [steps] = useState(() => stepsFor(install));
  const step = steps[index];
  const last = index === steps.length - 1;
  const installing = step.key === 'install';

  const go = (next: number) => {
    setIndex(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const leave = (then?: () => void) => {
    router.dismissTo('/(tabs)/dashboard');
    then?.();
  };

  // Voltar do Android anda um passo para trás
  useFocusEffect(
    React.useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (index === 0) return false;
        setIndex(index - 1);
        return true;
      });
      return () => sub.remove();
    }, [index])
  );

  const finish = async (then?: () => void) => {
    try {
      await form.save();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      leave(
        then ??
          (form.choice === 'solo'
            ? undefined
            : () => router.push({ pathname: '/settings', params: { open: 'pairing' } }))
      );
    } catch (err) {
      Alert.alert('Não foi possível salvar', errorMessage(err));
    }
  };
  const skip = async () => {
    await form.skip();
    leave();
  };

  const canAdvance = step.key !== 'accounts' || form.usedAccounts.length > 0;

  return (
    <ScreenContainer scrollable={false} paddingHorizontal={0} contentContainerStyle={styles.screen}>
      <View style={styles.header}>
        <ScreenHeader
          title={step.title}
          onBack={index > 0 ? () => go(index - 1) : undefined}
          right={last || installing ? undefined : <Button label="Pular" variant="ghost" size="sm" onPress={skip} />}
        />
        <View
          style={styles.progress}
          accessibilityRole="progressbar"
          accessibilityLabel={`Passo ${index + 1} de ${steps.length}`}
        >
          {steps.map((s, i) => (
            <View key={s.key} style={[styles.dot, i <= index && styles.dotDone]} />
          ))}
        </View>
      </View>

      <Animated.View ref={containerRef} style={[styles.flex, { paddingBottom: keyboardInsetAnim }]}>
        <ScrollView
          ref={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={32}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {step.text ? <Text style={styles.text}>{step.text}</Text> : null}
          {step.key === 'install' ? (
            <InstallStep way={install} />
          ) : step.key === 'your-data' ? (
            <YourDataStep />
          ) : step.key === 'start' ? (
            <StartStep
              form={form}
              onFocus={scrollToFocused}
              onRestore={() => router.push({ pathname: '/settings', params: { open: 'backup' } })}
            />
          ) : step.key === 'house' ? (
            <HouseholdStep form={form} />
          ) : step.key === 'accounts' ? (
            <AccountsStep form={form} onFocus={scrollToFocused} />
          ) : step.key === 'payments' ? (
            <PaymentsStep form={form} />
          ) : (
            <NoticesStep onSetupBank={() => void finish(() => router.push('/notification-inbox'))} />
          )}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing[6]) }]}>
          <Button
            label={installing ? 'Continuar sem instalar' : step.key === 'start' ? 'Começar' : last ? 'Concluir' : 'Continuar'}
            icon={last ? 'checkmark' : 'arrow-forward'}
            variant={installing ? 'secondary' : 'primary'}
            size="lg"
            fullWidth
            loading={form.saving}
            disabled={!canAdvance}
            onPress={() => (last ? finish() : go(index + 1))}
          />
        </View>
      </Animated.View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 0, paddingBottom: 0 },
  flex: { flex: 1 },
  header: { paddingHorizontal: layout.screenPadding, gap: spacing[4] },
  progress: { flexDirection: 'row', gap: spacing[3] },
  dot: { flex: 1, height: 4, borderRadius: radius.full, backgroundColor: colors.border },
  dotDone: { backgroundColor: colors.primary },
  content: { paddingHorizontal: layout.screenPadding, paddingVertical: spacing[8], gap: spacing[8] },
  text: { ...typography.text.body, color: colors.textSecondary },
  footer: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing[5],
    backgroundColor: colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
});
