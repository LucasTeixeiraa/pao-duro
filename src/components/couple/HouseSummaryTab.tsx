import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { useHouseBudget } from '../../hooks/useHouseBudget';
import { useSheet } from '../../hooks/useSheet';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { isExpenseClassification } from '../../utils/classification';
import { capitalizeFirst } from '../../utils/formatters';
import { Card, MoneyText, SectionHeader } from '../ui';
import { Columns } from '../Columns';
import { CoupleGoalsSection } from './CoupleGoalsSection';
import { CoupleSyncCard } from './CoupleSyncCard';
import { HouseBudgetCard } from './HouseBudgetCard';
import { HouseBudgetSheet, HouseBudgetTarget } from './HouseBudgetSheet';
import { SharedExpenseList } from './SharedExpenseList';

/** A Dois com uma renda só: orçamento da casa, quem gastou, metas e a lista. Sem acerto. */
export const HouseSummaryTab: React.FC<{ monthKey: string; partnerName: string }> = ({ monthKey, partnerName }) => {
  const { transactions, isPrivacyMode, sharedSummary, household } = useFinancial();
  const controller = useHouseBudget(monthKey);
  const { status } = controller;
  const sheet = useSheet<HouseBudgetTarget>();

  const houseTransactions = useMemo(
    () =>
      transactions.filter(
        (tx) => tx.isShared && isExpenseClassification(tx.classification) && tx.date.startsWith(monthKey)
      ),
    [transactions, monthKey]
  );
  const settlement = sharedSummary?.settlement;
  const iEarn = household.earner === 'me';
  // Quem tem a renda banca a meta inteira, mesmo antes de a receita do mês ser lançada
  const income = Math.max(1, settlement?.myOverrideIncome ?? settlement?.myCalculatedIncome ?? 0);

  return (
    <>
      <Columns
        left={
          <>
            <HouseBudgetCard
              status={status}
              monthKey={monthKey}
              isPrivacyMode={isPrivacyMode}
              onEditTotal={() => sheet.open({ kind: 'total' })}
              onEditCategory={(line) => sheet.open({ kind: 'category', key: line.key })}
              onAddCategory={() => sheet.open({ kind: 'new' })}
            />

            {status.spent > 0 ? (
              <Card variant="default">
                <Text style={styles.title}>Quem lançou</Text>
                <View style={styles.bar}>
                  <View style={[styles.mine, { flex: Math.max(0.01, status.paidByMe) }]} />
                  <View style={[styles.partner, { flex: Math.max(0.01, status.paidByPartner) }]} />
                </View>
                <View style={styles.row}>
                  <View>
                    <Text style={styles.caption}>Você</Text>
                    <MoneyText value={status.paidByMe} privacy={isPrivacyMode} style={styles.value} />
                  </View>
                  <View style={styles.right}>
                    <Text style={styles.caption} numberOfLines={1}>
                      {capitalizeFirst(partnerName)}
                    </Text>
                    <MoneyText value={status.paidByPartner} privacy={isPrivacyMode} style={styles.value} />
                  </View>
                </View>
              </Card>
            ) : null}
          </>
        }
        right={
          <>
            <CoupleSyncCard partnerName={partnerName} />

            <CoupleGoalsSection
              myIncome={iEarn ? income : 0}
              partnerIncome={iEarn ? 0 : Math.max(1, settlement?.partnerIncome ?? 0)}
              partnerName={partnerName}
              isPrivacyMode={isPrivacyMode}
            />

            <View>
              <SectionHeader title={`Gastos da casa (${houseTransactions.length})`} />
              <SharedExpenseList
                transactions={houseTransactions}
                monthMyPct={100}
                partnerName={partnerName}
                isPrivacyMode={isPrivacyMode}
                singleIncome
              />
            </View>
          </>
        }
      />

      <HouseBudgetSheet
        key={`house-budget-${sheet.sheetKey}`}
        visible={sheet.visible}
        target={sheet.payload}
        controller={controller}
        onClose={sheet.close}
      />
    </>
  );
};

const styles = StyleSheet.create({
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  value: { ...typography.monetary.body, color: colors.textPrimary },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: layout.cardGap },
  right: { alignItems: 'flex-end', flexShrink: 1 },
  bar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: radius.full,
    overflow: 'hidden',
    marginVertical: spacing[6],
    gap: 2,
  },
  mine: { backgroundColor: colors.primary },
  partner: { backgroundColor: colors.couple },
});
