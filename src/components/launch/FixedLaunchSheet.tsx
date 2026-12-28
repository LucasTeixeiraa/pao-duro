import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { HouseFunding } from '../../domain/household';
import { buildFixedOccurrence, fixedLaunchDate, resolveFixedFunding } from '../../domain/reminders/fixedLaunch';
import { closeFixedLaunch, FixedLaunchRequest, requestFixedLaunch, useFixedLaunchRequest } from '../../hooks/fixedLaunchStore';
import { promptWithdrawAfterFixedLaunch } from '../../hooks/provisionPrompt';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { FixedExpense } from '../../types';
import { toCents } from '../../utils/currencyMath';
import { formatDateOnlyBR, getTodayDateString, getTodayDateTimeString } from '../../utils/formatters';
import { runWithPressLock } from '../../utils/pressLock';
import { isDueDateLaunched, getLaunchedFixedDates } from '../../utils/recurrence';
import { HouseExpenseToggle } from '../couple/HouseExpenseToggle';
import { Button, FieldRow, ModalSheet, MoneyField } from '../ui';

interface FixedLaunchFormProps {
  request: FixedLaunchRequest;
  fixedExpense: FixedExpense;
}

/** Conteúdo da folha: tudo vem da fixa; só o valor pode mudar (conta de luz varia). */
const FixedLaunchForm: React.FC<FixedLaunchFormProps> = ({ request, fixedExpense: fe }) => {
  const {
    allCategories,
    paymentMethods,
    accounts,
    creditCards,
    transactions,
    savingsGoals,
    addTransaction,
    isPrivacyMode,
    isSingleIncome,
    household,
  } = useFinancial();
  const [cents, setCents] = useState(toCents(fe.amount));
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  // Uma renda só: conta fixa é da casa, a não ser que a pessoa diga que não
  const [isHouse, setIsHouse] = useState(true);
  const [houseFunding, setHouseFunding] = useState<HouseFunding>('house');
  const canChooseFunding = isSingleIncome && household.earner === 'partner';
  const paidFromHouse = canChooseFunding && isHouse && houseFunding === 'house';

  const category = allCategories.find((c) => c.id === fe.categoryId);
  const paymentMethod = paymentMethods.find((p) => p.id === fe.paymentMethodId);
  const today = getTodayDateString();
  const launchDate = fixedLaunchDate(fe, request.dueDate, today);
  const alreadyLaunched = useMemo(
    () => isDueDateLaunched(fe, request.dueDate, getLaunchedFixedDates(transactions).get(fe.id) ?? []),
    [fe, request.dueDate, transactions]
  );

  const funding = resolveFixedFunding({ fixedExpense: fe, category, paymentMethod, accounts, cards: creditCards });
  const source = funding.creditCardId
    ? creditCards.find((c) => c.id === funding.creditCardId)?.name
    : accounts.find((a) => a.id === funding.accountId)?.name;
  const methodName = paymentMethod?.name ?? fe.paymentMethodName;

  const save = async () => {
    setSaving(true);
    try {
      const time = getTodayDateTimeString().slice(11);
      await addTransaction({
        ...buildFixedOccurrence({
          fixedExpense: fe,
          category,
          paymentMethod,
          accounts,
          cards: creditCards,
          amountCents: cents,
          date: `${launchDate}T${time}`,
        }),
        ...(isSingleIncome && isHouse
          ? { isShared: true, paidBy: 'me' as const, houseFunding: canChooseFunding ? houseFunding : 'house' }
          : null),
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      closeFixedLaunch();
      // Fixa anual provisionada: oferece pagar com o que a caixinha juntou
      promptWithdrawAfterFixedLaunch(fe.id, cents, savingsGoals);
    } catch (err) {
      Alert.alert(
        'Não foi possível lançar',
        err instanceof Error && err.message ? err.message : 'Tente novamente.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <View>
        <FieldRow
          label="Vencimento"
          value={formatDateOnlyBR(request.dueDate)}
          hint={launchDate === today ? 'Lança com a data de hoje' : `Lança com a data ${formatDateOnlyBR(launchDate)}`}
          icon="calendar-outline"
          divider
        />
        <FieldRow
          label="Categoria"
          value={category?.name ?? fe.categoryName}
          icon={category?.icon ?? fe.categoryIcon}
          iconFamily="material"
          color={category?.color ?? fe.categoryColor}
          divider
        />
        <FieldRow
          label="Pagamento"
          value={[methodName, paidFromHouse ? 'Conta da casa' : source].filter(Boolean).join(' · ') || 'Conta padrão'}
          icon={funding.creditCardId ? 'card-outline' : 'wallet-outline'}
        />
      </View>
      <MoneyField
        label="Valor"
        hint="Mude se a conta deste mês veio diferente."
        cents={cents}
        onChangeCents={setCents}
        concealed={isPrivacyMode}
      />
      {isSingleIncome ? (
        <HouseExpenseToggle
          value={isHouse}
          onChange={setIsHouse}
          funding={canChooseFunding ? houseFunding : undefined}
          onChangeFunding={setHouseFunding}
        />
      ) : null}
      {alreadyLaunched ? (
        <Text style={styles.notice}>Esta conta já foi lançada neste vencimento.</Text>
      ) : null}
      <Button
        label="Lançar conta"
        icon="checkmark"
        size="lg"
        fullWidth
        loading={saving}
        disabled={saving || cents <= 0 || alreadyLaunched}
        onPress={() => runWithPressLock(saveLock, save)}
      />
    </View>
  );
};

/**
 * Folha "Lançar conta fixa", montada uma vez no layout das abas. Abre por
 * `requestFixedLaunch` (toque no aviso, Início ou Calendário).
 */
export const FixedLaunchHost: React.FC = () => {
  const request = useFixedLaunchRequest();
  const { fixedExpenses, isLoading } = useFinancial();
  // Mantém o conteúdo durante a animação de fechar
  const [lastRequest, setLastRequest] = useState(request);
  if (request && request !== lastRequest) setLastRequest(request);
  const shown = request ?? lastRequest;
  const fe = shown ? fixedExpenses.find((f) => f.id === shown.fixedExpenseId) : undefined;

  // A fixa foi excluída depois do aviso: não há o que lançar
  const orphan = !!request && !fe && !isLoading;
  useEffect(() => {
    if (orphan) closeFixedLaunch();
  }, [orphan]);

  return (
    <ModalSheet
      visible={!!request && !!fe}
      onClose={closeFixedLaunch}
      title="Lançar conta fixa"
      subtitle={fe?.title}
    >
      {shown && fe ? (
        <FixedLaunchForm key={`${shown.fixedExpenseId}:${shown.dueDate}`} request={shown} fixedExpense={fe} />
      ) : null}
    </ModalSheet>
  );
};

interface LaunchFixedButtonProps {
  fixedExpenseId: string;
  dueDate: string;
  title: string;
}

/** Botão "Lançar" das listas de contas (alvo de 48dp, pílula menor por dentro). */
export const LaunchFixedButton: React.FC<LaunchFixedButtonProps> = ({ fixedExpenseId, dueDate, title }) => (
  <TouchableOpacity
    style={styles.launchTouch}
    onPress={() => requestFixedLaunch({ fixedExpenseId, dueDate })}
    activeOpacity={0.7}
    accessibilityRole="button"
    accessibilityLabel={`Lançar ${title}`}
  >
    <View style={styles.launchPill}>
      <Text style={styles.launchText}>Lançar</Text>
    </View>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  form: {
    gap: spacing[8],
    paddingBottom: spacing[6],
  },
  notice: {
    ...typography.text.caption,
    color: colors.warning,
  },
  launchTouch: {
    minHeight: layout.touchTarget,
    minWidth: layout.touchTarget,
    justifyContent: 'center',
    alignItems: 'center',
  },
  launchPill: {
    paddingHorizontal: spacing[8],
    paddingVertical: spacing[3],
    borderRadius: radius.full,
    backgroundColor: withAlpha(colors.primary, 0.16),
  },
  launchText: {
    ...typography.text.caption,
    color: colors.primaryLight,
    fontWeight: '700',
  },
});
