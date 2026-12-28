import { formatDayMonth } from '../../utils/billing';
import type { MonthForecast } from '../../utils/forecast';

/** `warn`: passa do planejado, mas não falta dinheiro. */
export type ForecastTone = 'ok' | 'warn' | 'bad';

/** A previsão numa frase: junta o fim do mês e os próximos 60 dias, do risco mais grave ao mais leve. */
export function forecastHeadline(
  risks: MonthForecast['risks'],
  firstNegativeDate: string | null
): { text: string; tone: ForecastTone } {
  if (firstNegativeDate) return { text: `As contas ficam no vermelho em ${formatDayMonth(firstNegativeDate)}`, tone: 'bad' };
  if (risks.includes('negative_cash')) return { text: 'As contas devem fechar no vermelho', tone: 'bad' };
  if (risks.includes('negative_result')) return { text: 'O mês deve fechar no negativo', tone: 'bad' };
  if (risks.includes('budget_overrun')) return { text: 'Os gastos devem passar dos tetos', tone: 'warn' };
  return { text: 'O mês deve fechar no azul', tone: 'ok' };
}
