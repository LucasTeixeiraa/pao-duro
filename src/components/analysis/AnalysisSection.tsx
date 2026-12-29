import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { useFinancial } from '../../context/FinancialContext';
import { useAnalysis } from '../../hooks/useAnalysis';
import { colors } from '../../theme/colors';
import { CategoryPieChart } from '../CategoryPieChart';
import { Columns } from '../Columns';
import { MonthlyHistoryChart } from '../MonthlyHistoryChart';
import { PaymentMethodsBreakdown } from '../PaymentMethodsBreakdown';
import { Card, FieldRow, SegmentedControl } from '../ui';
import { CommitmentsCard } from './CommitmentsCard';
import { CutSimulatorCard } from './CutSimulatorCard';
import { HabitsCards } from './HabitsCards';
import { MonthChangesCard } from './MonthChangesCard';
import { MonthPaceCard } from './MonthPaceCard';
import { SavingOpportunitiesCard } from './SavingOpportunitiesCard';
import { SavingsRateCard, SpendingTrendCard } from './TrendCards';

export type AnalysisView = 'save' | 'month' | 'trend' | 'habits';

const VIEWS = [
  { key: 'save', label: 'Economizar' },
  { key: 'month', label: 'Mês' },
  { key: 'trend', label: 'Tendência' },
  { key: 'habits', label: 'Hábitos' },
] as const;

interface AnalysisSectionProps {
  monthKey: string;
  onCreateLimit: (categoryId: string, suggestedCents: number) => void;
}

/** Planejar › Análises: uma pergunta por vista, para não virar uma rolagem sem fim. */
export const AnalysisSection: React.FC<AnalysisSectionProps> = ({ monthKey, onCreateLimit }) => {
  const {
    paymentMethodExpenses,
    selectedMonthCategoryExpenses,
    selectedMonthTransactions,
    monthlyHistory,
    setSelectedMonth,
    dashboardPeriod,
    isPrivacyMode,
  } = useFinancial();
  const router = useRouter();
  const [view, setView] = useState<AnalysisView>('save');
  const source = useAnalysis(monthKey);

  return (
    <>
      <SegmentedControl options={VIEWS} value={view} onChange={setView} accessibilityLabel="Tipo de análise" />
      {view === 'save' ? (
        <Columns
          left={
            <>
              <SavingOpportunitiesCard source={source} onCreateLimit={onCreateLimit} />
              <CutSimulatorCard source={source} />
            </>
          }
          right={
            <>
              <Card variant="default" padding="none">
                <FieldRow
                  label="Pensando numa compra?"
                  value="Vale parcelar?"
                  hint="Veja os juros e se a parcela cabe no mês"
                  icon="calculator-outline"
                  color={colors.info}
                  onPress={() => router.push('/installment-simulator')}
                />
              </Card>
              <CommitmentsCard source={source} />
            </>
          }
        />
      ) : view === 'month' ? (
        <Columns
          left={
            <>
              <MonthPaceCard key={monthKey} source={source} />
              <MonthChangesCard source={source} />
            </>
          }
          right={
            <CategoryPieChart
              data={selectedMonthCategoryExpenses}
              transactions={selectedMonthTransactions}
              periodLabel={dashboardPeriod.label}
              isPrivacyMode={isPrivacyMode}
            />
          }
        />
      ) : view === 'trend' ? (
        <Columns
          left={
            <>
              <SpendingTrendCard key={monthKey} source={source} />
              <SavingsRateCard source={source} />
            </>
          }
          right={
            <MonthlyHistoryChart
              data={monthlyHistory}
              selectedMonthKey={monthKey}
              onSelectMonth={setSelectedMonth}
              isPrivacyMode={isPrivacyMode}
            />
          }
        />
      ) : (
        <Columns
          left={<HabitsCards source={source} />}
          right={
            <PaymentMethodsBreakdown
              data={paymentMethodExpenses}
              isPrivacyMode={isPrivacyMode}
              periodLabel={dashboardPeriod.label}
            />
          }
        />
      )}
    </>
  );
};
