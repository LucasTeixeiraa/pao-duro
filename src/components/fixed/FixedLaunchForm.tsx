import React, { useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { HouseFunding } from '../../domain/household';
import { buildFixedOccurrence, fixedLaunchDate, resolveFixedFunding } from '../../domain/reminders/fixedLaunch';
import { FixedLaunchRequest } from '../../hooks/fixedLaunchStore';
import { promptWithdrawAfterFixedLaunch } from '../../hooks/provisionPrompt';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { FixedExpense } from '../../types';
import { toCents } from '../../utils/currencyMath';
import { daysBetween, dueLabel } from '../../utils/dueLabel';
import { formatDateOnlyBR, getTodayDateString, getTodayDateTimeString } from '../../utils/formatters';
import { runWithPressLock } from '../../utils/pressLock';
import { getLaunchedFixedDates, getSkipsOf, isDueDateLaunched, isDueDateSkipped } from '../../utils/recurrence';
import { HouseExpenseToggle } from '../couple/HouseExpenseToggle';
import { Button, FieldRow, MoneyField } from '../ui';
import { PaidOnField } from './PaidOnField';
import { SkipFixedSection } from './SkipFixedSection';

interface FixedLaunchFormProps {
  request: FixedLaunchRequest;
  fixedExpense: FixedExpense;
  onDone: () => void;
}

/**
 * Lançar ou ignorar uma cobrança de conta fixa. Tudo vem da fixa: só mudam o valor (conta de luz
 * varia) e o dia do pagamento. Usado na folha das abas e em Ajustes › Despesas fixas.
 */
export const FixedLaunchForm: React.FC<FixedLaunchFormProps> = ({ request, fixedExpense: fe, onDone }) => {
  const {
    allCategories,
    paymentMethods,
    accounts,
    creditCards,
    transactions,
    savingsGoals,
    addTransaction,
    unskipFixedExpenseDates,
    isPrivacyMode,
    isSingleIncome,
    household,
  } = useFinancial();
  const [cents, setCents] = useState(toCents(fe.amount));
  const [saving, setSaving] = useState(false);
  const [skipping, setSkipping] = useState(request.skip === true || isDueDateSkipped(fe, request.dueDate));
  const saveLock = useRef(false);
  // Uma renda só: conta fixa é da casa, a não ser que a pessoa diga que não
  const [isHouse, setIsHouse] = useState(true);
  const [houseFunding, setHouseFunding] = useState<HouseFunding>('house');
  const canChooseFunding = isSingleIncome && household.earner === 'partner';
  const paidFromHouse = canChooseFunding && isHouse && houseFunding === 'house';

  const category = allCategories.find((c) => c.id === fe.categoryId);
  const paymentMethod = paymentMethods.find((p) => p.id === fe.paymentMethodId);
  const today = getTodayDateString();
  // Longe do vencimento o rótulo só repetiria a data
  const due = dueLabel(daysBetween(today, request.dueDate), request.dueDate);
  const [paidOn, setPaidOn] = useState(() => fixedLaunchDate(fe, request.dueDate, today));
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
          date: `${paidOn}T${time}`,
        }),
        ...(isSingleIncome && isHouse
          ? { isShared: true, paidBy: 'me' as const, houseFunding: canChooseFunding ? houseFunding : 'house' }
          : null),
      });
      // Lançou uma que estava ignorada: se o lançamento for apagado depois, ela volta a ser cobrada
      const skips = getSkipsOf(fe, request.dueDate);
      if (skips.length > 0) await unskipFixedExpenseDates(fe.id, skips);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onDone();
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

  if (skipping) {
    return (
      <View style={styles.form}>
        <SkipFixedSection fixedExpense={fe} dueDate={request.dueDate} onDone={onDone} />
        {isDueDateSkipped(fe, request.dueDate) ? null : (
          <Button label="Voltar para lançar" variant="ghost" icon="arrow-back" fullWidth onPress={() => setSkipping(false)} />
        )}
      </View>
    );
  }

  return (
    <View style={styles.form}>
      <View>
        <FieldRow
          label="Vencimento"
          value={formatDateOnlyBR(request.dueDate)}
          hint={due.text.startsWith('Dia') ? undefined : due.text}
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
      <PaidOnField fixedExpense={fe} dueDate={request.dueDate} today={today} value={paidOn} onChange={setPaidOn} />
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
      {alreadyLaunched ? null : (
        <Button
          label="Ignorar esta cobrança"
          variant="ghost"
          icon="play-skip-forward-outline"
          fullWidth
          onPress={() => setSkipping(true)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  form: {
    gap: spacing[8],
    paddingBottom: spacing[6],
  },
  notice: {
    ...typography.text.caption,
    color: colors.warning,
  },
});
