import { useEffect, useRef } from 'react';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { syncForecastAlert } from '../services/forecastAlert';
import { useMonthForecast } from './useMonthForecast';

/**
 * Mantém a notificação da previsão de fim de mês em dia com os dados:
 * depois da carga e quando os riscos (ou o resultado previsto) mudam.
 */
export function useForecastAlert(): void {
  const { db } = useDatabase();
  const { isLoading } = useFinancial();
  const forecast = useMonthForecast();
  const forecastRef = useRef(forecast);
  useEffect(() => {
    forecastRef.current = forecast;
  }, [forecast]);

  // Só reage ao que muda o aviso, não a cada lançamento que não altera o risco
  const signature = `${forecast.monthKey}|${forecast.risks.join(',')}|${Math.round(forecast.projectedResult)}|${Math.round(forecast.projectedCash)}`;

  useEffect(() => {
    if (isLoading || !db) return;
    syncForecastAlert(db, forecastRef.current).catch((err) =>
      console.warn('[Previsão] Não foi possível atualizar o aviso:', err)
    );
  }, [isLoading, db, signature]);
}
