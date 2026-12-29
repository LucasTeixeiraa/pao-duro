import React, { useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFinancial } from '../../context/FinancialContext';
import { canProvision, getProvisionPlan } from '../../domain/savings/annualProvision';
import { getContributionStatus } from '../../domain/savings/scheduledContribution';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { FixedExpense } from '../../types';
import { getTodayDateString } from '../../utils/formatters';
import { runWithPressLock } from '../../utils/pressLock';
import { MoneyText, Switch } from '../ui';

/** Dia padrão do lembrete da parcela (o usuário muda na edição da caixinha). */
const DEFAULT_PROVISION_DAY = 5;

interface ProvisionToggleProps {
  fixedExpense: FixedExpense;
}

/**
 * Interruptor "Guardar um pouco por mês" das fixas de intervalo longo (IPVA, IPTU,
 * seguro). Ligar cria uma caixinha vinculada que recebe a parcela do mês como
 * aporte programado; desligar só tira o vínculo: o dinheiro guardado fica lá.
 */
export const ProvisionToggle: React.FC<ProvisionToggleProps> = ({ fixedExpense: fe }) => {
  const {
    savingsGoals,
    transactions,
    paymentMethods,
    allCategories,
    activeAccounts,
    addSavingsGoal,
    updateSavingsGoal,
    isPrivacyMode,
  } = useFinancial();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const goal = savingsGoals.find((g) => g.provisionFixedId === fe.id);
  // Mesmo cálculo do card no Planejar: o que falta no mês já desconta o que entrou nele
  const { plan, status } = useMemo(() => {
    if (!goal) return { plan: null, status: null };
    const today = getTodayDateString();
    return {
      plan: getProvisionPlan(fe, goal, transactions, today),
      status: getContributionStatus(goal, transactions, today),
    };
  }, [fe, goal, transactions]);

  if (!canProvision(fe)) return null;

  const enable = async () => {
    const accountId =
      paymentMethods.find((p) => p.id === fe.paymentMethodId)?.accountId ??
      allCategories.find((c) => c.id === fe.categoryId)?.accountId ??
      activeAccounts[0]?.id;
    await addSavingsGoal({
      name: fe.title.slice(0, 40),
      targetAmount: 0,
      currentAmount: 0,
      color: fe.categoryColor || colors.primary,
      icon: 'cube-outline',
      accountId,
      autoDay: DEFAULT_PROVISION_DAY,
      autoAccountId: accountId,
      provisionFixedId: fe.id,
      isCompleted: false,
    });
  };

  const disable = async () => {
    if (!goal) return;
    await updateSavingsGoal({
      ...goal,
      provisionFixedId: undefined,
      autoAmount: undefined,
      autoDay: undefined,
      autoAccountId: undefined,
    });
  };

  const onChange = (on: boolean) =>
    runWithPressLock(lock, async () => {
      setBusy(true);
      try {
        await (on ? enable() : disable());
      } catch (err) {
        Alert.alert('Não foi possível salvar', err instanceof Error ? err.message : 'Tente novamente.');
      } finally {
        setBusy(false);
      }
    });

  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: withAlpha(colors.vault, 0.16) }]}>
        <Ionicons name="cube-outline" size={layout.iconSm} color={colors.vaultLight} />
      </View>
      <View style={styles.texts}>
        <Text style={styles.label}>Guardar um pouco por mês</Text>
        <Text style={styles.description} numberOfLines={2}>
          {!goal ? (
            'Cria uma caixinha e avisa quanto guardar a cada mês.'
          ) : plan?.isCovered ? (
            `Caixinha ${goal.name} · valor da conta já guardado`
          ) : status && status.remaining > 0 ? (
            <>
              Caixinha {goal.name} · guardar <MoneyText value={status.remaining} privacy={isPrivacyMode} /> este mês
            </>
          ) : status ? (
            `Caixinha ${goal.name} · valor do mês já guardado`
          ) : (
            `Caixinha ${goal.name}`
          )}
        </Text>
      </View>
      <Switch
        value={Boolean(goal)}
        disabled={busy}
        onValueChange={(v) => void onChange(v)}
        trackColor={{ false: colors.border, true: colors.primaryDark }}
        thumbColor={goal ? colors.primaryLight : colors.textMuted}
        accessibilityLabel="Guardar um pouco por mês"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    minHeight: 48,
    marginBottom: spacing[5],
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
  },
  label: {
    ...typography.text.body,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  description: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
});
