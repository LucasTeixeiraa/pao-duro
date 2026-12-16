import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { planFixedReminders, planInvoiceReminders } from '../domain/reminders/planReminders';
import { runBudgetAlerts } from '../domain/reminders/runBudgetAlerts';
import { planContributionReminders } from '../domain/savings/scheduledContribution';
import { scheduleBudgetAlert, syncScheduledReminders } from '../services/notifications';
import { getLaunchedFixedDates } from '../utils/recurrence';

/** Espera as mudanças assentarem (lançar várias contas seguidas gera um só replanejamento). */
const DEBOUNCE_MS = 1500;

const resyncListeners = new Set<() => void>();

/** Pede um replanejamento fora das dependências do hook (ex.: logo depois de a permissão ser dada). */
export function requestReminderResync(): void {
  resyncListeners.forEach((l) => l());
}

// O pedido automático de permissão acontece no máximo uma vez por sessão do app
let askedPermissionThisSession = false;

/**
 * Mantém os avisos agendados em dia: ao abrir o app, ao voltar para ele e
 * depois de qualquer mudança em fixas, cartões, lançamentos ou preferências.
 * Na mesma rodada, dispara o alerta de teto das categorias (80% e 100%).
 * Montado uma vez, no layout das abas.
 */
export function useReminderSync(): void {
  const { db } = useDatabase();
  const {
    isLoading,
    fixedExpenses,
    transactions,
    creditCards,
    invoicePayments,
    notificationPrefs,
    categories,
    savingsGoals,
  } = useFinancial();
  const [tick, setTick] = useState(0);
  // Um replanejamento por vez: o seguinte espera o anterior terminar
  const chain = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') bump();
    });
    resyncListeners.add(bump);
    return () => {
      sub.remove();
      resyncListeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    if (isLoading) return;
    const timer = setTimeout(() => {
      chain.current = chain.current.then(async () => {
        try {
          const now = new Date();
          const daysBefore = notificationPrefs.reminderDaysBefore;
          const fixed = notificationPrefs.fixedExpenseRemindersEnabled
            ? planFixedReminders({
                fixedExpenses,
                launched: getLaunchedFixedDates(transactions),
                now,
                daysBefore,
              })
            : [];
          const invoices = notificationPrefs.dueDateRemindersEnabled
            ? planInvoiceReminders({ cards: creditCards, transactions, payments: invoicePayments, now, daysBefore })
            : [];
          // O aporte é ligado caixinha a caixinha: a própria escolha já é o consentimento
          const contributions = planContributionReminders(savingsGoals, transactions, now);
          const reminders = [...fixed, ...invoices, ...contributions];
          // Só pede permissão sozinho quando há conta a avisar (o lembrete diário não basta)
          const ask = reminders.length > 0 && !askedPermissionThisSession;
          if (ask) askedPermissionThisSession = true;
          await syncScheduledReminders(reminders, notificationPrefs.dailyReminderEnabled, ask);
        } catch (error) {
          console.warn('[Lembretes] Não foi possível agendar os avisos:', error);
        }
        if (!db || !notificationPrefs.budgetAlertsEnabled) return;
        try {
          await runBudgetAlerts(db, { categories, transactions, now: new Date(), fire: scheduleBudgetAlert });
        } catch (error) {
          console.warn('[Lembretes] Não foi possível verificar os tetos:', error);
        }
      });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [db, isLoading, fixedExpenses, transactions, creditCards, invoicePayments, notificationPrefs, categories, savingsGoals, tick]);
}
