import { fromCents, toCents } from '../utils/currencyMath';

/**
 * Projeção de fim de mês na visão "minha parte" do casal. A consulta SQL já traz o
 * saldo do mês e a projeção (saldo menos as despesas fixas ainda não lançadas); a
 * diferença entre os dois é o que falta lançar, que sai do saldo rateado.
 */
export function projectEndBalanceForSplitView(
  sql: { netBalance: number; projectedEndBalance: number },
  splitNetBalance: number
): number {
  const pendingFixedCents = toCents(sql.netBalance) - toCents(sql.projectedEndBalance);
  return fromCents(toCents(splitNetBalance) - pendingFixedCents);
}
