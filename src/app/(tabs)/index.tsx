import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useReceiptPrefill } from '../../hooks/useReceiptPrefill';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { DateTimePickerModal } from '../../components/DateTimePickerModal';
import { FixedExpensesModal } from '../../components/FixedExpensesModal';
import { AmountInput, AmountInputHandle } from '../../components/launch/AmountInput';
import { DescriptionField } from '../../components/launch/DescriptionField';
import { FixedExpenseFields } from '../../components/launch/FixedExpenseFields';
import { InstallmentsSelector } from '../../components/launch/InstallmentsSelector';
import { LinkAccountChip } from '../../components/launch/LinkAccountChip';
import { LaunchHeader } from '../../components/launch/LaunchHeader';
import { LaunchPicker, LaunchPickers } from '../../components/launch/LaunchPickers';
import { LaunchShortcuts } from '../../components/launch/LaunchShortcuts';
import { ACCOUNT_SOURCE_HINT, SAVE_LABEL } from '../../components/launch/launchLabels';
import { LaunchFieldsSkeleton } from '../../components/launch/LaunchSkeleton';
import { OverdraftWarning } from '../../components/launch/OverdraftWarning';
import { SplitSection } from '../../components/launch/SplitSection';
import { TransferSection } from '../../components/launch/TransferSection';
import { ReceiptAttachmentBox } from '../../components/ReceiptAttachmentBox';
import { ScreenContainer } from '../../components/ScreenContainer';
import { TagSelector } from '../../components/TagSelector';
import { Button, Card, FieldRow, SegmentedControl } from '../../components/ui';
import { useFinancial } from '../../context/FinancialContext';
import { useKeyboardAwareForm } from '../../hooks/useKeyboardAwareForm';
import { useLaunchFocusEffect } from '../../hooks/useLaunchFocusEffect';
import { useLaunchForm } from '../../hooks/useLaunchForm';
import { useTabBarClearance } from '../../hooks/useTabBarClearance';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { TransactionClassification } from '../../types';
import {
  formatCentsToBRL,
  formatCurrency,
  formatDateTimeBR,
  getTodayDateString,
  maskValue,
} from '../../utils/formatters';

const KINDS = [
  { key: 'despesa_variavel', label: 'Despesa', color: colors.expense },
  { key: 'receita', label: 'Receita', color: colors.income },
  { key: 'despesa_fixa', label: 'Fixa', color: colors.warning },
  { key: 'transferencia_interna', label: 'Transferir', color: colors.secondary },
] as const;

const isClassification = (value?: string): value is TransactionClassification =>
  KINDS.some((k) => k.key === value);

export default function LaunchScreen() {
  const params = useLocalSearchParams<{
    initialClassification?: string;
    t?: string;
    focus?: string;
  }>();
  const {
    isLoading,
    activeAccounts,
    paymentMethods,
    savingsGoals,
    isPrivacyMode,
    tags,
    addTag,
  } = useFinancial();
  const form = useLaunchForm();
  const tabBarClearance = useTabBarClearance();
  const { selectClassification, refreshDateToNow } = form;
  // Comprovante compartilhado: preenche o formulário e avisa se já foi lançado
  useReceiptPrefill(form);

  const amountRef = useRef<AmountInputHandle>(null);
  const [picker, setPicker] = useState<LaunchPicker>(null);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [fixedManagerVisible, setFixedManagerVisible] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Atalho vindo do menu rápido (segurar o +): aplica o tipo pedido a cada novo toque
  const shortcutKey = `${params.initialClassification ?? ''}|${params.t ?? ''}`;
  const [appliedShortcut, setAppliedShortcut] = useState('|');
  if (shortcutKey !== appliedShortcut) {
    setAppliedShortcut(shortcutKey);
    if (isClassification(params.initialClassification)) {
      selectClassification(params.initialClassification);
    }
  }

  // Teclado: rodapé acima dele e rolagem até o campo focado (a barra de abas some)
  // O valor é o primeiro campo (scrollToTop): com o teclado aberto, atalhos e valor ficam à vista
  const { containerRef, scrollRef, onScroll, keyboardVisible, keyboardInsetAnim, scrollToFocused, scrollToTop } =
    useKeyboardAwareForm();

  useLaunchFocusEffect(amountRef, params.focus, refreshDateToNow);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    []
  );

  const handleSave = async () => {
    try {
      const message = await form.save();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      amountRef.current?.blur();
      Keyboard.dismiss();
      setToast(message);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 3500);
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(
        'Não foi possível salvar',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    }
  };

  const money = (value: number) => maskValue(formatCurrency(value), isPrivacyMode);
  const { activeCategory, activeSubcategory, activeAccount, activeCard, activePaymentMethod } = form;
  const amountColor = form.isIncome ? colors.income : colors.textPrimary;
  const dateLabel = form.dateTime.startsWith(getTodayDateString())
    ? `Hoje às ${form.dateTime.split('T')[1] ?? ''}`
    : formatDateTimeBR(form.dateTime);

  return (
    <ScreenContainer scrollable={false} paddingHorizontal={0} contentContainerStyle={styles.screen}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <Animated.View ref={containerRef} style={[styles.flex, { paddingBottom: keyboardInsetAnim }]}>
          <ScrollView
            ref={scrollRef}
            onScroll={onScroll}
            scrollEventThrottle={32}
            style={styles.flex}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Com o teclado aberto, o resumo encolhe e os atalhos ficam compactos para sobrar espaço aos campos */}
            <LaunchHeader compact={keyboardVisible} />
            {isLoading ? null : <LaunchShortcuts form={form} compact={keyboardVisible} />}

            <SegmentedControl
              options={KINDS}
              value={form.classification}
              onChange={selectClassification}
              accessibilityLabel="Tipo de lançamento"
            />

            <AmountInput
              ref={amountRef}
              cents={form.cents}
              onChangeCents={form.setCents}
              label={form.isTransfer ? 'Valor da transferência' : 'Valor'}
              color={amountColor}
              onFocus={scrollToTop}
            />

            {isLoading ? (
              <LaunchFieldsSkeleton />
            ) : form.isTransfer ? (
              <TransferSection form={form} isPrivacyMode={isPrivacyMode} onOpenPicker={setPicker} />
            ) : (
              <>
                <Card variant="default" padding="none">
                  <FieldRow
                    label="Categoria"
                    value={activeCategory?.name}
                    placeholder="Nenhuma categoria deste tipo"
                    icon={activeCategory?.icon ?? 'category'}
                    iconFamily="material"
                    color={activeCategory?.color}
                    onPress={activeCategory ? () => setPicker('category') : undefined}
                    divider
                  />
                  {activeCategory && activeCategory.subcategories.length > 0 ? (
                    <FieldRow
                      label="Subcategoria"
                      value={activeSubcategory}
                      icon="pricetag-outline"
                      color={activeCategory.color}
                      onPress={() => setPicker('subcategory')}
                      divider
                    />
                  ) : null}
                  <FieldRow
                    label={form.isIncome ? 'Recebido por' : 'Forma de pagamento'}
                    value={activePaymentMethod?.name}
                    icon={activePaymentMethod?.icon ?? 'wallet-outline'}
                    color={activePaymentMethod?.color}
                    onPress={() => setPicker('payment')}
                    divider
                  />
                  {form.isCreditPurchase ? (
                    <FieldRow
                      label="Cartão"
                      value={activeCard?.name}
                      hint="Entra na fatura · não mexe no saldo das contas"
                      icon="card-outline"
                      color={activeCard?.color ?? colors.secondary}
                      onPress={form.activeCards.length > 1 ? () => setPicker('card') : undefined}
                    />
                  ) : (
                    <FieldRow
                      label={form.isIncome ? 'Entra na conta' : 'Sai da conta'}
                      value={activeAccount?.name}
                      placeholder="Cadastre uma conta em Carteira"
                      hint={
                        activeAccount
                          ? `${ACCOUNT_SOURCE_HINT[form.accountSource]}Saldo ${money(activeAccount.balance)}`
                          : undefined
                      }
                      icon="business-outline"
                      color={activeAccount?.color ?? colors.secondary}
                      onPress={activeAccount ? () => setPicker('account') : undefined}
                    />
                  )}
                </Card>

                <LinkAccountChip form={form} />

                {form.canInstallment ? (
                  <InstallmentsSelector
                    cents={form.cents}
                    value={form.installmentsCount}
                    onChange={form.setInstallmentsCount}
                  />
                ) : null}

                {form.isFixed ? (
                  <FixedExpenseFields form={form} onManage={() => setFixedManagerVisible(true)} />
                ) : null}
              </>
            )}

            <OverdraftWarning overdraft={form.overdraft} isPrivacyMode={isPrivacyMode} />
            <DescriptionField form={form} onFocus={scrollToFocused} />

            {form.canSplit ? <SplitSection form={form} /> : null}

            <Card variant="default" padding="none">
              <FieldRow
                label="Data e hora"
                value={dateLabel}
                icon="calendar-outline"
                color={colors.secondary}
                onPress={() => setDatePickerVisible(true)}
                trailing={
                  form.dateEdited ? (
                    <Button label="Agora" variant="ghost" size="sm" onPress={form.resetDateToNow} />
                  ) : undefined
                }
              />
            </Card>

            {!form.isTransfer ? (
              <View>
                <TagSelector
                  availableTags={tags}
                  selectedTags={form.selectedTags}
                  onToggleTag={(name) =>
                    form.setSelectedTags((prev) =>
                      prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name]
                    )
                  }
                  onCreateTag={addTag}
                />
                <ReceiptAttachmentBox
                  receiptUri={form.receiptUri}
                  onChangeReceipt={form.setReceiptUri}
                />
              </View>
            ) : null}
          </ScrollView>

          <View
            style={[
              styles.footer,
              !keyboardVisible && { paddingBottom: tabBarClearance - spacing[6] },
            ]}
          >
            {toast ? (
              <View style={styles.toast} accessibilityLiveRegion="polite">
                <Ionicons name="checkmark-circle" size={layout.iconMd} color={colors.income} />
                <Text style={styles.toastText} numberOfLines={2}>
                  {toast}
                </Text>
              </View>
            ) : null}
            <Button
              label={`${
                form.isTransfer && form.transferKind === 'bank_to_vault'
                  ? 'Guardar'
                  : form.isTransfer && form.transferKind === 'vault_to_bank'
                    ? 'Resgatar'
                    : SAVE_LABEL[form.classification]
              }${
                form.cents > 0 ? ` · ${maskValue(formatCentsToBRL(form.cents), isPrivacyMode)}` : ''
              }`}
              icon={form.isTransfer ? 'swap-horizontal' : 'checkmark-circle-outline'}
              size="lg"
              fullWidth
              loading={form.isSaving}
              disabled={form.cents <= 0}
              onPress={() => void handleSave()}
            />
          </View>
        </Animated.View>
      </TouchableWithoutFeedback>

      <DateTimePickerModal
        visible={datePickerVisible}
        initialDateTime={form.dateTime}
        onClose={() => setDatePickerVisible(false)}
        onConfirm={(value) => {
          form.setDateTime(value);
          setDatePickerVisible(false);
        }}
      />
      <FixedExpensesModal
        visible={fixedManagerVisible}
        onClose={() => setFixedManagerVisible(false)}
      />
      <LaunchPickers
        form={form}
        active={picker}
        onClose={() => setPicker(null)}
        accounts={activeAccounts}
        paymentMethods={paymentMethods}
        vaults={savingsGoals}
        isPrivacyMode={isPrivacyMode}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingTop: 0,
    paddingBottom: 0,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingBottom: spacing[10],
    gap: layout.cardGap,
  },
  footer: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing[5],
    paddingBottom: spacing[6],
    gap: spacing[4],
    backgroundColor: colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[5],
    borderRadius: radius.md,
    backgroundColor: colors.incomeSoft,
  },
  toastText: {
    flex: 1,
    ...typography.text.caption,
    color: colors.textPrimary,
    fontWeight: typography.weight.bold,
  },
});
