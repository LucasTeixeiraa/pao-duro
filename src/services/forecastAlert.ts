import { SQLiteDatabase } from 'expo-sqlite';
import { AppSettingsRepository, SETTING_KEYS } from '../db/repositories';
import { MonthForecast } from '../utils/forecast';
import { formatMonthYearBR } from '../utils/formatters';
import { cancelScheduledByType, scheduleForecastAlert } from './notifications';

/** Depois de avisar, só avisa de novo do mesmo risco após este intervalo. */
const REPEAT_AFTER_MS = 3 * 24 * 60 * 60 * 1000;
const ALERT_HOUR = 9;

interface AlertState {
  monthKey: string;
  risks: string;
  /** Quando a notificação foi (ou será) mostrada, em ms */
  triggerAt: number;
}

/** Próximo horário de aviso (hoje às 9h se ainda não passou; senão amanhã às 9h). */
function nextAlertDate(now: Date): Date {
  const date = new Date(now);
  date.setHours(ALERT_HOUR, 0, 0, 0);
  if (date.getTime() <= now.getTime() + 60_000) date.setDate(date.getDate() + 1);
  return date;
}

function describe(forecast: MonthForecast): { title: string; body: string } {
  // "Novembro de 2026" → "Novembro"
  const month = formatMonthYearBR(forecast.monthKey).split(' ')[0];
  if (forecast.risks.includes('negative_cash')) {
    return {
      title: '⚠️ Suas contas devem fechar no vermelho',
      body: `Pelo ritmo atual, o saldo nas contas fica negativo no fim de ${month.toLowerCase()}, contando fixas e faturas.`,
    };
  }
  if (forecast.risks.includes('negative_result')) {
    return {
      title: `⚠️ ${month} deve fechar no negativo`,
      body: 'Pelo ritmo atual, as despesas passam as receitas. Abra a Previsão para ver os detalhes.',
    };
  }
  return {
    title: '⚠️ Gastos acima dos tetos',
    body: 'Pelo ritmo atual, os gastos do mês passam da soma dos tetos.',
  };
}

/**
 * Mantém agendada (ou cancela) a notificação da previsão de fim de mês.
 * Sem risco: cancela. Com risco: agenda para as 9h; se o aviso ainda não saiu,
 * só atualiza o texto; se já saiu, repete o mesmo risco só depois de 3 dias.
 * Nunca pede permissão (usa a que já existe).
 */
export async function syncForecastAlert(db: SQLiteDatabase, forecast: MonthForecast): Promise<void> {
  const key = SETTING_KEYS.forecastAlertState;
  if (forecast.risks.length === 0) {
    await cancelScheduledByType(['month_forecast']);
    await AppSettingsRepository.delete(db, key);
    return;
  }

  const risks = forecast.risks.join(',');
  const now = new Date();
  let previous: AlertState | null = null;
  try {
    const raw = await AppSettingsRepository.get(db, key);
    previous = raw ? (JSON.parse(raw) as AlertState) : null;
  } catch {
    previous = null;
  }

  let triggerAt: number;
  if (previous && previous.triggerAt > now.getTime()) {
    // Ainda não saiu: mantém o horário e atualiza os números
    triggerAt = previous.triggerAt;
  } else if (
    previous &&
    previous.monthKey === forecast.monthKey &&
    previous.risks === risks &&
    now.getTime() - previous.triggerAt < REPEAT_AFTER_MS
  ) {
    return; // Mesmo aviso mostrado há pouco
  } else {
    triggerAt = nextAlertDate(now).getTime();
  }

  const { title, body } = describe(forecast);
  const scheduled = await scheduleForecastAlert(title, body, new Date(triggerAt));
  if (scheduled) {
    const state: AlertState = { monthKey: forecast.monthKey, risks, triggerAt };
    await AppSettingsRepository.set(db, key, JSON.stringify(state));
  }
}
