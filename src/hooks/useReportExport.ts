import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { generateMonthlyReportHTML } from '../services/monthlyReportHtml';
import { useFinancial } from '../context/FinancialContext';
import { printAndShareReport } from '../services/printReport';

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
