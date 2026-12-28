import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { generateMonthlyReportHTML, printAndShareReport } from '../components/MonthlyReportPDF';
import { useFinancial } from '../context/FinancialContext';

/** Relatório em PDF do período escolhido no Início. */
export function useReportExport() {
  const { dashboardPeriod, selectedMonthSummary, selectedMonthTransactions, selectedMonthCategoryExpenses } =
    useFinancial();
  const [exporting, setExporting] = useState(false);

  const exportReport = useCallback(async () => {
    setExporting(true);
    try {
      await printAndShareReport(
        generateMonthlyReportHTML(
          selectedMonthSummary,
          selectedMonthTransactions,
          selectedMonthCategoryExpenses,
          dashboardPeriod.label
        )
      );
    } catch {
      Alert.alert('Não foi possível gerar o relatório', 'Tente novamente.');
    } finally {
      setExporting(false);
    }
  }, [dashboardPeriod.label, selectedMonthSummary, selectedMonthTransactions, selectedMonthCategoryExpenses]);

  return { exportReport, exporting, periodLabel: dashboardPeriod.label };
}
