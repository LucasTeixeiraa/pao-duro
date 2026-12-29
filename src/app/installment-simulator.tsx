import React, { useMemo, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ColumnChart } from '../components/analysis/ColumnChart';
import { ScreenContainer } from '../components/ScreenContainer';
import { Card, CardDivider, Chip, MoneyField, MoneyText, ScreenHeader } from '../components/ui';
import { useFinancial } from '../context/FinancialContext';
import { getCommitmentShare } from '../domain/analysis/commitmentShare';
import { getTrend } from '../domain/analysis/trend';
import { getOpenInstallments } from '../domain/commitments/openInstallments';
import { getInstallmentCost, projectPurchase, PurchaseVerdict } from '../domain/purchase/installmentPlan';
import { useAnalysis } from '../hooks/useAnalysis';
import { useKeyboardAwareForm } from '../hooks/useKeyboardAwareForm';
import { colors, withAlpha } from '../theme/colors';
import { layout, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { fromCents } from '../utils/currencyMath';
import { capitalizeFirst, formatMonthLongBR, formatMonthShortBR, formatPercentage, getCurrentMonthKey, getTodayDateString } from '../utils/formatters';

const COUNTS = [2, 3, 4, 5, 6, 8, 10, 12, 18, 24];
const AVERAGE_MONTHS = 3;

const VERDICTS: Record<
  PurchaseVerdict,
  { title: string; icon: React.ComponentProps<typeof Ionicons>['name']; color: string }
> = {
  fits: { title: 'Cabe no seu mês', icon: 'checkmark-circle', color: colors.income },
  tight: { title: 'Cabe, mas aperta', icon: 'alert-circle', color: colors.warning },
  no: { title: 'Não cabe no seu mês', icon: 'close-circle', color: colors.expense },
};

/** "Vale a pena parcelar?": juros embutidos e se a parcela cabe com o que já está comprometido. */
export default function InstallmentSimulatorScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ cents?: string; count?: string }>();
  const { fixedExpenses, transactions, creditCards, isPrivacyMode } = useFinancial();
  const [cashCents, setCashCents] = useState(Number(params.cents) || 0);
  const [count, setCount] = useState(COUNTS.includes(Number(params.count)) ? Number(params.count) : 10);
  // Vazia = preço dividido, sem juros
  const [customCents, setCustomCents] = useState(0);
  const [month, setMonth] = useState<string | null>(null);
  const { containerRef, scrollRef, onScroll, keyboardInsetAnim } = useKeyboardAwareForm();

  const startMonth = getCurrentMonthKey();
  const { txs, lastCompleteMonth } = useAnalysis(startMonth);
  const averages = useMemo(() => {
    const trend = getTrend(txs, lastCompleteMonth, AVERAGE_MONTHS);
    const mean = (pick: (t: (typeof trend)[number]) => number) =>
      Math.round(trend.reduce((sum, t) => sum + pick(t), 0) / Math.max(1, trend.length));
    return { incomeCents: mean((t) => t.incomeCents), expenseCents: mean((t) => t.expenseCents) };
  }, [txs, lastCompleteMonth]);
  const committed = useMemo(
    () => ({
      fixedCents: getCommitmentShare(fixedExpenses, 0).monthlyCents,
      openInstallments: getOpenInstallments(transactions, creditCards, getTodayDateString()).months,
    }),
    [fixedExpenses, transactions, creditCards]
  );

  const installmentCents = customCents || Math.round(cashCents / count);
  const cost = getInstallmentCost({ cashCents, installmentCents, installments: count });
  const plan = projectPurchase({ startMonth, installmentCents, installments: count, ...averages, ...committed });
  const verdict = plan.verdict ? VERDICTS[plan.verdict] : null;
  const picked = plan.months.find((m) => m.month === month) ?? plan.months[0];
  const monthsToSave = installmentCents > 0 ? Math.ceil(cashCents / installmentCents) : 0;
  const money = (cents: number) => <MoneyText value={fromCents(cents)} privacy={isPrivacyMode} />;

  return (
    <ScreenContainer scrollable={false} paddingHorizontal={0} contentContainerStyle={styles.screen}>
      <Animated.View ref={containerRef} style={[styles.flex, { paddingBottom: keyboardInsetAnim }]}>
        <ScrollView
          ref={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={32}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <ScreenHeader title="Vale parcelar?" subtitle="Simulação: nada é lançado" onBack={() => router.back()} />

          <Card variant="default" style={styles.form}>
            <MoneyField label="Preço à vista" cents={cashCents} onChangeCents={setCashCents} autoFocus={!params.cents} />
            <View>
              <Text style={styles.label}>Em quantas vezes</Text>
              <View style={styles.chips}>
                {COUNTS.map((n) => (
                  <Chip key={n} label={`${n}x`} selected={n === count} onPress={() => setCount(n)} />
                ))}
              </View>
            </View>
            <MoneyField
              label="Valor da parcela"
              hint={customCents ? undefined : 'Deixe zerado se for sem juros'}
              cents={customCents}
              onChangeCents={setCustomCents}
            />
          </Card>

          {cashCents > 0 ? (
            <>
              <Card variant="highlight" accent={verdict?.color ?? colors.info}>
                {verdict ? (
                  <View style={styles.row}>
                    <Ionicons name={verdict.icon} size={layout.iconLg} color={verdict.color} />
                    <Text style={[styles.headline, styles.flex, { color: verdict.color }]}>{verdict.title}</Text>
                  </View>
                ) : null}
                <Text style={styles.text}>
                  {count}x de {money(installmentCents)}, até {formatMonthLongBR(plan.lastMonth, true)}.
                </Text>
                {plan.leftoverCents !== null ? (
                  <Text style={styles.text}>
                    {plan.leftoverCents >= 0 ? 'Num mês comum, ainda sobram ' : 'Num mês comum, vão faltar '}
                    {money(Math.abs(plan.leftoverCents))}.
                  </Text>
                ) : (
                  <Text style={styles.caption}>Lance suas receitas para saber se cabe no mês.</Text>
                )}
                <CardDivider style={styles.divider} />
                {cost.extraCents > 0 ? (
                  <Text style={styles.text}>
                    Parcelado sai {money(cost.extraCents)} mais caro: juros de{' '}
                    {formatPercentage(cost.monthlyRatePct, 1)} ao mês.
                  </Text>
                ) : (
                  <Text style={styles.text}>Sem juros: o total é o mesmo do preço à vista.</Text>
                )}
                {monthsToSave > 1 ? (
                  <Text style={styles.caption}>
                    Guardando {money(installmentCents)} por mês, você compra à vista em {monthsToSave} meses, sem ficar
                    devendo.
                  </Text>
                ) : null}
              </Card>

              <Card variant="default" style={styles.form}>
                <View>
                  <Text style={styles.title}>O que já está comprometido</Text>
                  <Text style={styles.caption}>Fixas, parcelas em aberto e esta compra</Text>
                </View>
                <ColumnChart
                  columns={plan.months.map((m) => ({
                    key: m.month,
                    label: formatMonthShortBR(m.month).slice(0, 3),
                    value: fromCents(m.beforeCents + m.purchaseCents),
                    description: formatMonthLongBR(m.month, true),
                  }))}
                  selectedKey={picked.month}
                  onSelect={setMonth}
                  reference={averages.incomeCents > 0 ? fromCents(averages.incomeCents) : undefined}
                />
                <Text style={styles.caption}>
                  {capitalizeFirst(formatMonthLongBR(picked.month, true))}: {money(picked.beforeCents + picked.purchaseCents)}
                  {picked.purchaseCents > 0 ? <> ({money(picked.purchaseCents)} desta compra)</> : null}
                </Text>
                {plan.peakPct !== null ? (
                  <View style={styles.note}>
                    <Text style={styles.caption}>
                      No pior mês, {formatPercentage(plan.peakPct, 0)} da sua renda média já sai comprometida. A linha
                      tracejada é a renda.
                    </Text>
                  </View>
                ) : null}
              </Card>
            </>
          ) : null}
        </ScrollView>
      </Animated.View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 0, paddingBottom: 0 },
  flex: { flex: 1 },
  content: { paddingHorizontal: layout.screenPadding, paddingBottom: spacing[12], gap: layout.cardGap },
  form: { gap: spacing[7] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[4], marginBottom: spacing[4] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4], marginTop: spacing[4] },
  label: { ...typography.text.caption, color: colors.textSecondary },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  headline: { ...typography.text.sectionTitle },
  text: { ...typography.text.body, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  divider: { marginVertical: spacing[6] },
  note: { padding: spacing[6], borderRadius: radius.md, backgroundColor: withAlpha(colors.info, 0.1) },
});
