import React, { useCallback, useEffect, useMemo } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { useHouseBudget } from '../../hooks/useHouseBudget';
import { useSheet } from '../../hooks/useSheet';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { capitalizeFirst, formatPercentage } from '../../utils/formatters';
import { Columns } from '../Columns';
import { Button, Card, CardDivider, Chip, MoneyText, SectionHeader } from '../ui';
import { errorMessage } from '../wallet/sheetStyles';
import { CoupleGoalsSection } from './CoupleGoalsSection';
import { CoupleSyncCard } from './CoupleSyncCard';
import { HouseBudgetCard } from './HouseBudgetCard';
import { HouseBudgetSheet, HouseBudgetTarget } from './HouseBudgetSheet';
import { IncomeSheet } from './IncomeSheet';
import { SharedExpenseList } from './SharedExpenseList';

type WeightPreset = 'proportional' | 'equal' | 'allPartner' | 'allMe';

interface CoupleSummaryTabProps {
  monthKey: string;
  partnerName: string;
  /** Abre a aba "Cálculo do ajuste" */
  onOpenCalculator: () => void;
}

/**
 * Aba "Resumo" de A Dois: quanto cada um pagou no mês, rendas e rateio, orçamento da casa,
 * metas, sincronização e as despesas divididas do mês.
 */
export const CoupleSummaryTab: React.FC<CoupleSummaryTabProps> = ({
  monthKey,
  partnerName,
  onOpenCalculator,
}) => {
  const router = useRouter();
  const {
    sharedSummary,
    loadSharedSummary,
    updateCoupleSettlement,
    selectedMonthTransactions,
    isPrivacyMode,
  } = useFinancial();

  const incomeSheet = useSheet();
  const budget = useHouseBudget(monthKey);
  const budgetSheet = useSheet<HouseBudgetTarget>();

  useEffect(() => {
    void loadSharedSummary(monthKey);
  }, [monthKey, loadSharedSummary]);

  const settlement = sharedSummary?.settlement;
  const myPct = settlement?.myWeightPct ?? 50;
  const partnerPct = settlement?.partnerWeightPct ?? 50;
  const manual = settlement?.isManualWeight ?? false;
  const receiver = sharedSummary?.netReceiver ?? 'none';
  const myIncome = settlement?.myOverrideIncome ?? settlement?.myCalculatedIncome ?? 0;
  const partnerIncome = settlement?.partnerIncome ?? 0;

  const sharedTransactions = useMemo(
    () => selectedMonthTransactions.filter((tx) => tx.isShared && !tx.houseFunding),
    [selectedMonthTransactions]
  );
  const openInMonth = sharedTransactions.filter((tx) => !tx.settlementId).length;
  // Mês quitado = tem despesas divididas e todas já entraram em algum acerto
  const settled = sharedTransactions.length > 0 && openInMonth === 0;

  const applyPreset = useCallback(
    async (preset: WeightPreset) => {
      void Haptics.selectionAsync();
      try {
        if (preset === 'proportional') {
          await updateCoupleSettlement(monthKey, { isManualWeight: false });
        } else {
          const mine = preset === 'equal' ? 50 : preset === 'allMe' ? 100 : 0;
          await updateCoupleSettlement(monthKey, {
            isManualWeight: true,
            myWeightPct: mine,
            partnerWeightPct: 100 - mine,
          });
        }
        await loadSharedSummary(monthKey);
      } catch (err) {
        Alert.alert('Não foi possível mudar o rateio', errorMessage(err));
      }
    },
    [monthKey, updateCoupleSettlement, loadSharedSummary]
  );

  let headline = 'Tudo em dia';
  let detail = 'Ninguém deve nada neste mês.';
  let tint: string = colors.coupleLight;
  if (settled) {
    headline = 'Mês quitado';
    detail = 'Todas as despesas divididas deste mês já entraram em um acerto.';
    tint = colors.income;
  } else if (receiver === 'me') {
    detail = `Neste mês você pagou a mais; ${partnerName} deve a diferença.`;
    tint = colors.income;
  } else if (receiver === 'partner') {
    detail = `Neste mês ${partnerName} pagou a mais; você deve a diferença.`;
    tint = colors.expense;
  }

  return (
    <>
      <Columns
        left={
          <>
            <Card variant="highlight" accent={colors.couple}>
              <Text style={[styles.overline, { color: colors.coupleLight }]}>Acerto do mês</Text>
              <Text style={[styles.headline, { color: tint }]} numberOfLines={1} adjustsFontSizeToFit>
                {!settled && receiver === 'me' ? (
                  <>
                    Você recebe <MoneyText value={sharedSummary?.netAmount ?? 0} privacy={isPrivacyMode} />
                  </>
                ) : !settled && receiver === 'partner' ? (
                  <>
                    Você paga <MoneyText value={sharedSummary?.netAmount ?? 0} privacy={isPrivacyMode} />
                  </>
                ) : (
                  headline
                )}
              </Text>
              <Text style={styles.caption}>{detail}</Text>
              <CardDivider style={styles.divider} />
              <View style={styles.metrics}>
                <View style={styles.metric}>
                  <Text style={styles.caption}>Dividido</Text>
                  <MoneyText value={sharedSummary?.totalShared ?? 0} privacy={isPrivacyMode} style={styles.metricValue} />
                </View>
                <View style={styles.metric}>
                  <Text style={styles.caption}>Você pagou</Text>
                  <MoneyText value={sharedSummary?.myPaid ?? 0} privacy={isPrivacyMode} style={styles.metricValue} />
                </View>
                <View style={styles.metric}>
                  <Text style={styles.caption} numberOfLines={1}>
                    {capitalizeFirst(partnerName)} pagou
                  </Text>
                  <MoneyText value={sharedSummary?.partnerPaid ?? 0} privacy={isPrivacyMode} style={styles.metricValue} />
                </View>
              </View>
              <View style={styles.actions}>
                <Button label="Calcular o ajuste" icon="calculator-outline" fullWidth onPress={onOpenCalculator} />
              </View>
            </Card>

            <Card variant="default">
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={styles.title}>Rateio do mês</Text>
                  <Text style={styles.caption}>
                    {manual ? 'Definido à mão' : 'Proporcional às rendas'}
                  </Text>
                </View>
                <Button label="Rendas" variant="ghost" size="sm" icon="pencil" onPress={() => incomeSheet.open()} />
              </View>

              <View style={styles.bar} accessibilityLabel={`Você ${formatPercentage(myPct, 2)}, ${partnerName} ${formatPercentage(partnerPct, 2)}`}>
                <View style={[styles.barMine, { flex: Math.max(0.01, myPct) }]} />
                <View style={[styles.barPartner, { flex: Math.max(0.01, partnerPct) }]} />
              </View>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.caption}>Você · {formatPercentage(myPct, 2)}</Text>
                  <MoneyText value={myIncome} privacy={isPrivacyMode} style={styles.metricValue} />
                </View>
                <View style={styles.right}>
                  <Text style={styles.caption} numberOfLines={1}>
                    {capitalizeFirst(partnerName)} · {formatPercentage(partnerPct, 2)}
                  </Text>
                  {partnerIncome > 0 ? (
                    <MoneyText value={partnerIncome} privacy={isPrivacyMode} style={styles.metricValue} />
                  ) : (
                    <Text style={styles.metricValue}>Não informada</Text>
                  )}
                </View>
              </View>

              <View style={styles.chips}>
                <Chip label="Proporcional" color={colors.couple} selected={!manual} onPress={() => void applyPreset('proportional')} />
                <Chip label="50/50" color={colors.couple} selected={manual && myPct === 50} onPress={() => void applyPreset('equal')} />
                <Chip label="Tudo meu" color={colors.couple} selected={manual && myPct === 100} onPress={() => void applyPreset('allMe')} />
                <Chip label={`Tudo de ${partnerName}`} color={colors.couple} selected={manual && myPct === 0} onPress={() => void applyPreset('allPartner')} />
              </View>
              <View style={styles.rulesButton}>
                <Button
                  label="Regras de divisão"
                  variant="ghost"
                  size="sm"
                  icon="git-branch-outline"
                  onPress={() => router.push('/split-rules')}
                />
              </View>
            </Card>
          </>
        }
        right={
          <>
            <HouseBudgetCard
              status={budget.status}
              monthKey={monthKey}
              isPrivacyMode={isPrivacyMode}
              onEditTotal={() => budgetSheet.open({ kind: 'total' })}
              onEditCategory={(line) => budgetSheet.open({ kind: 'category', key: line.key })}
              onAddCategory={() => budgetSheet.open({ kind: 'new' })}
            />

            <CoupleGoalsSection
              myIncome={myIncome}
              partnerIncome={partnerIncome}
              partnerName={partnerName}
              isPrivacyMode={isPrivacyMode}
            />

            <CoupleSyncCard partnerName={partnerName} onSynced={() => void loadSharedSummary(monthKey)} />

            <View>
              <SectionHeader title={`Despesas divididas (${sharedTransactions.length})`} />
              <SharedExpenseList
                transactions={sharedTransactions}
                monthMyPct={myPct}
                partnerName={partnerName}
                isPrivacyMode={isPrivacyMode}
              />
            </View>
          </>
        }
      />

      <IncomeSheet
        key={`income-${incomeSheet.sheetKey}`}
        visible={incomeSheet.visible}
        monthKey={monthKey}
        partnerName={partnerName}
        onClose={incomeSheet.close}
      />
      <HouseBudgetSheet
        key={`house-budget-${budgetSheet.sheetKey}`}
        visible={budgetSheet.visible}
        target={budgetSheet.payload}
        controller={budget}
        onClose={budgetSheet.close}
      />
    </>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  right: {
    alignItems: 'flex-end',
    flexShrink: 1,
  },
  overline: {
    ...typography.text.overline,
  },
  headline: {
    ...typography.monetary.title,
    marginTop: spacing[2],
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    marginVertical: spacing[6],
  },
  metrics: {
    flexDirection: 'row',
    gap: spacing[6],
  },
  metric: {
    flex: 1,
  },
  metricValue: {
    ...typography.monetary.body,
    color: colors.textPrimary,
  },
  actions: {
    marginTop: spacing[7],
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[6],
  },
  bar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: radius.full,
    overflow: 'hidden',
    marginVertical: spacing[6],
    gap: 2,
  },
  barMine: {
    backgroundColor: colors.primary,
  },
  barPartner: {
    backgroundColor: colors.couple,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
    marginTop: spacing[7],
  },
  rulesButton: {
    alignSelf: 'flex-start',
    marginTop: spacing[5],
  },
});
