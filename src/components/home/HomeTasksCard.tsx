import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFinancial } from '../../context/FinancialContext';
import { useDatabase } from '../../db/DatabaseContext';
import { HouseholdRepository } from '../../db/repositories';
import { resolveMonthToOffer } from '../../domain/closures';
import { daysWithoutLaunch, STALE_AFTER_DAYS } from '../../domain/home/staleData';
import { useMonthCloseDay } from '../../hooks/useMonthCloseDay';
import { usePendingInboxCount } from '../../hooks/useNotificationInbox';
import { useWeeklyReviewOffer } from '../../hooks/useWeeklyReview';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { toCents } from '../../utils/currencyMath';
import { formatMonthLongBR, getTodayDateString } from '../../utils/formatters';
import { Card } from '../ui';
import { OpeningBalanceSheet } from '../wallet/OpeningBalanceSheet';

interface HomeTask {
  key: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  title: string;
  caption: string;
  onPress: () => void;
}

/**
 * O que falta fazer para os números do Início valerem: avisos do banco na fila,
 * dias sem lançar, contas sem saldo, revisão da semana e mês a fechar. Some quando está tudo em dia.
 */
export const HomeTasksCard: React.FC = () => {
  const router = useRouter();
  const {
    transactions,
    transactionsVersion,
    closures,
    activeAccounts,
    isSharedAccountActive,
    isSingleIncome,
    household,
  } = useFinancial();
  const { db } = useDatabase();
  const inboxCount = usePendingInboxCount();
  const offerReview = useWeeklyReviewOffer();
  const [closeDay] = useMonthCloseDay();
  const [balancesVisible, setBalancesVisible] = useState(false);
  const today = getTodayDateString();

  const staleDays = useMemo(() => daysWithoutLaunch(transactions, today), [transactions, today]);
  const cashAccounts = useMemo(() => activeAccounts.filter((a) => a.type !== 'investment'), [activeAccounts]);
  // Quem não tem a renda não precisa manter saldos: acompanha o orçamento da casa
  const withoutIncome = isSingleIncome && household.earner === 'partner';
  const noBalances = !withoutIncome && cashAccounts.length > 0 && cashAccounts.every((a) => toCents(a.balance) === 0);
  const monthToClose = useMemo(() => {
    const closedMonths = closures
      .filter((c) => c.kind === 'month_close' && c.status === 'confirmed')
      .map((c) => c.periodStart.slice(0, 7));
    return resolveMonthToOffer({ setting: closeDay, today, closedMonths });
  }, [closures, closeDay, today]);

  // O app antigo da outra pessoa não conhece gasto da casa nem orçamento: relido a cada sincronização
  const [partnerOutdated, setPartnerOutdated] = useState(false);
  useEffect(() => {
    if (!db || !isSharedAccountActive) return;
    let alive = true;
    HouseholdRepository.partnerNeedsUpdate(db)
      .then((outdated) => {
        if (alive) setPartnerOutdated(outdated);
      })
      .catch((err) => console.warn('[Início] falha ao ler a versão da outra pessoa', err));
    return () => {
      alive = false;
    };
  }, [db, isSharedAccountActive, transactionsVersion]);

  const tasks: HomeTask[] = [];
  if (inboxCount > 0) {
    tasks.push({
      key: 'inbox',
      icon: 'notifications-outline',
      color: colors.primaryLight,
      title: inboxCount === 1 ? '1 aviso do banco para lançar' : `${inboxCount} avisos do banco para lançar`,
      caption: 'Confira e lance com um toque',
      onPress: () => router.push('/notification-inbox'),
    });
  }
  if (staleDays !== null && staleDays >= STALE_AFTER_DAYS) {
    tasks.push({
      key: 'stale',
      icon: 'time-outline',
      color: colors.warning,
      title: `${staleDays} dias sem lançar nada`,
      caption: 'Os números abaixo podem estar desatualizados. Importe o extrato do banco',
      onPress: () => router.push('/import'),
    });
  }
  if (noBalances && transactions.length > 0) {
    tasks.push({
      key: 'balances',
      icon: 'wallet-outline',
      color: colors.info,
      title: 'Informe o saldo das contas',
      caption: 'Estão todas zeradas. Com o saldo, a previsão funciona',
      onPress: () => setBalancesVisible(true),
    });
  }
  if (isSingleIncome && household.earner === 'me' && !household.accountId) {
    tasks.push({
      key: 'house-account',
      icon: 'home-outline',
      color: colors.coupleLight,
      title: 'Escolha a conta da casa',
      caption: 'É dela que saem os gastos lançados no outro celular',
      onPress: () => router.push({ pathname: '/settings', params: { open: 'house' } }),
    });
  }
  if (isSharedAccountActive && partnerOutdated) {
    tasks.push({
      key: 'partner-update',
      icon: 'phone-portrait-outline',
      color: colors.warning,
      title: 'Atualize o outro celular',
      caption: 'A versão de lá é antiga e não entende os gastos da casa',
      onPress: () => router.push({ pathname: '/settings', params: { open: 'pairing' } }),
    });
  }
  if (offerReview) {
    tasks.push({
      key: 'weekly-review',
      icon: 'checkbox-outline',
      color: colors.info,
      title: 'Revisão da semana',
      caption: 'Dois minutos: dias sem lançar e gastos fora do normal',
      onPress: () => router.push('/weekly-review'),
    });
  }
  if (monthToClose) {
    tasks.push({
      key: 'close',
      icon: 'lock-closed-outline',
      color: colors.income,
      title: `Fechar ${formatMonthLongBR(monthToClose)}`,
      caption: 'Confira contas e faturas e veja quanto sobrou',
      onPress: () => router.push({ pathname: '/month-close', params: { month: monthToClose } }),
    });
  }

  return (
    <>
      {tasks.length > 0 ? (
        <Card variant="default" padding="none">
          {tasks.map((task, index) => (
            <TouchableOpacity
              key={task.key}
              style={[styles.row, index > 0 && styles.divider]}
              onPress={task.onPress}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`${task.title}. ${task.caption}`}
            >
              <View style={[styles.icon, { backgroundColor: withAlpha(task.color, 0.16) }]}>
                <Ionicons name={task.icon} size={layout.iconMd} color={task.color} />
              </View>
              <View style={styles.texts}>
                <Text style={styles.title} numberOfLines={1}>
                  {task.title}
                </Text>
                <Text style={styles.caption} numberOfLines={2}>
                  {task.caption}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={layout.iconSm} color={colors.textMuted} />
            </TouchableOpacity>
          ))}
        </Card>
      ) : null}
      <OpeningBalanceSheet
        visible={balancesVisible}
        accounts={cashAccounts}
        onDone={() => setBalancesVisible(false)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    minHeight: layout.rowMinHeight,
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing[5],
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  icon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1 },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
});
