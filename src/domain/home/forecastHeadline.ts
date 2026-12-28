import { formatDayMonth } from '../../utils/billing';
import type { MonthForecast } from '../../utils/forecast';

/** A previsão numa frase: junta o fim do mês e os próximos 60 dias, do risco mais grave ao mais leve. */
export function forecastHeadline(
  risks: MonthForecast['risks'],
  firstNegativeDate: string | null
): { text: string; atRisk: boolean } {
  if (firstNegativeDate) return { text: `As contas ficam no vermelho em ${formatDayMonth(firstNegativeDate)}`, atRisk: true };
  if (risks.includes('negative_cash')) return { text: 'As contas devem fechar no vermelho', atRisk: true };
  if (risks.includes('negative_result')) return { text: 'O mês deve fechar no negativo', atRisk: true };
  if (risks.includes('budget_overrun')) return { text: 'Os gastos devem passar dos tetos', atRisk: true };
  return { text: 'O mês deve fechar no azul', atRisk: false };
}
