import { useEffect, useRef } from 'react';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { runMonthlyReportIfDue } from '../services/monthlyReport';

/**
 * Uma vez por abertura do app, depois da carga: envia ao Drive o relatório em PDF
 * do mês anterior (e o backup), se ainda não foi enviado. Roda em segundo plano,
 * sem alertas: em caso de falha tenta de novo na próxima abertura.
 */
export function useMonthlyAutoReport(): void {
  const { db } = useDatabase();
  const { isLoading } = useFinancial();
  const ranRef = useRef(false);

  useEffect(() => {
    if (isLoading || !db || ranRef.current) return;
    ranRef.current = true;
    runMonthlyReportIfDue(db)
      .then((result) => {
        if (result.status === 'done') {
          if (__DEV__) console.log(`[Relatório] ${result.fileName} enviado ao Google Drive.`);
        }
      })
      .catch((err) => console.warn('[Relatório] Envio automático falhou; tenta na próxima abertura:', err));
  }, [isLoading, db]);
}
