import { useMemo } from 'react';
import { useFinancial } from '../context/FinancialContext';
import { formatDayMonth, getCardInvoiceState } from '../utils/billing';
import { addDaysToDateString, getTodayDateString } from '../utils/formatters';
import { getLaunchedFixedDates, getPendingDueDates, getRecurrenceLabel } from '../utils/recurrence';

export interface UpcomingBill {
  id: string;
  kind: 'fixed' | 'invoice';
  /** Só nas contas fixas: permite lançar direto da lista */
  fixedExpenseId?: string;
  title: string;
  subtitle: string;
  amount: number;
  dueDate: string; // 'YYYY-MM-DD'
  /** Dias até o vencimento (negativo = atrasada) */
  daysUntil: number;
  color: string;
  icon: string;
}

const daysBetween = (from: string, to: string): number => {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
};

/**
 * Próximas contas fixas ainda não lançadas e faturas de cartão em aberto,
 * ordenadas por vencimento. Olha `horizonDays` à frente a partir de hoje;
 * contas fixas do mês corrente que já venceram entram como atrasadas.
 */
export function useUpcomingBills(horizonDays = 30): UpcomingBill[] {
  const { fixedExpenses, creditCards, transactions, invoicePayments } = useFinancial();

  return useMemo(() => {
    const today = getTodayDateString();
    const limit = addDaysToDateString(today, horizonDays);
    const bills: UpcomingBill[] = [];

    // Vencimentos pela frequência real; os do mês corrente já vencidos e não lançados ficam como atrasados
    const launched = getLaunchedFixedDates(transactions);
    const from = `${today.slice(0, 7)}-01`;
    for (const fe of fixedExpenses) {
      for (const dueDate of getPendingDueDates(fe, from, limit, launched)) {
        bills.push({
          id: `fixed-${fe.id}-${dueDate}`,
          kind: 'fixed',
          fixedExpenseId: fe.id,
          title: fe.title,
          subtitle: `${fe.categoryName} · ${getRecurrenceLabel(fe)}`,
          amount: fe.amount,
          dueDate,
          daysUntil: daysBetween(today, dueDate),
          color: fe.categoryColor,
          icon: 'repeat',
        });
      }
    }

    const activeCards = creditCards.filter((c) => c.isActive);
    activeCards.forEach((card, index) => {
      // Compras no crédito sem cartão definido contam só no primeiro cartão
      const state = getCardInvoiceState(card, transactions, invoicePayments, index === 0);
      const invoices = [
        { info: state.closed, subtitle: 'Fechada · aguardando pagamento' },
        {
          info: state.open.remaining > 0 ? state.open : null,
          subtitle: `Aberta · fecha ${formatDayMonth(state.open.cycle.periodEnd)}`,
        },
      ];
      for (const { info, subtitle } of invoices) {
        if (!info) continue;
        bills.push({
          id: info.id,
          kind: 'invoice',
          title: `Fatura ${card.name}`,
          subtitle,
          amount: info.remaining,
          dueDate: info.cycle.dueDate,
          daysUntil: daysBetween(today, info.cycle.dueDate),
          color: card.color,
          icon: 'card',
        });
      }
    });

    return bills.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [fixedExpenses, creditCards, transactions, invoicePayments, horizonDays]);
}
