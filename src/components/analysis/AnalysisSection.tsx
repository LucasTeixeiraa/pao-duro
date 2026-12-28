import React, { useState } from 'react';
import { useFinancial } from '../../context/FinancialContext';
import { useAnalysis } from '../../hooks/useAnalysis';
import { CategoryPieChart } from '../CategoryPieChart';
import { MonthlyHistoryChart } from '../MonthlyHistoryChart';
import { PaymentMethodsBreakdown } from '../PaymentMethodsBreakdown';
import { SegmentedControl } from '../ui';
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
  const [view, setView] = useState<AnalysisView>('save');
  const source = useAnalysis(monthKey);

  return (
    <>
      <SegmentedControl options={VIEWS} value={view} onChange={setView} accessibilityLabel="Tipo de análise" />
      {view === 'save' ? (
        <>
          <SavingOpportunitiesCard source={source} onCreateLimit={onCreateLimit} />
          <CutSimulatorCard source={source} />
          <CommitmentsCard source={source} />
        </>
      ) : view === 'month' ? (
        <>
          <MonthPaceCard key={monthKey} source={source} />
          <MonthChangesCard source={source} />
          <CategoryPieChart
            data={selectedMonthCategoryExpenses}
            transactions={selectedMonthTransactions}
            periodLabel={dashboardPeriod.label}
            isPrivacyMode={isPrivacyMode}
          />
        </>
      ) : view === 'trend' ? (
        <>
          <SpendingTrendCard key={monthKey} source={source} />
          <SavingsRateCard source={source} />
          <MonthlyHistoryChart
            data={monthlyHistory}
            selectedMonthKey={monthKey}
            onSelectMonth={setSelectedMonth}
            isPrivacyMode={isPrivacyMode}
          />
        </>
      ) : (
        <>
          <HabitsCards source={source} />
          <PaymentMethodsBreakdown
            data={paymentMethodExpenses}
            isPrivacyMode={isPrivacyMode}
            periodLabel={dashboardPeriod.label}
          />
        </>
      )}
    </>
  );
};
