import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { requestDeposit } from './depositRequestStore';
import { requestFixedLaunch } from './fixedLaunchStore';

/**
 * Toque num aviso: conta fixa abre "Lançar conta fixa" já preenchida; fatura
 * abre a Carteira; alerta de teto abre o Planejar; aporte programado abre o
 * Guardar da caixinha já preenchido (só confirma com um toque). Vale com o app aberto e quando o toque é o que abre o app.
 */
export function useReminderResponses(): void {
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef(new Set<string>());

  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const key = `${response.notification.request.identifier}@${response.notification.date}`;
    if (handled.current.has(key)) return;
    handled.current.add(key);

    const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
    if (
      data.type === 'fixed_expense_reminder' &&
      typeof data.fixedExpenseId === 'string' &&
      typeof data.dueDate === 'string'
    ) {
      requestFixedLaunch({ fixedExpenseId: data.fixedExpenseId, dueDate: data.dueDate });
    } else if (data.type === 'due_date_reminder') {
      router.navigate('/cards');
    } else if (data.type === 'contribution_reminder' && typeof data.goalId === 'string') {
      requestDeposit(data.goalId);
      router.navigate('/goals');
    } else if (data.type === 'budget_alert') {
      router.navigate('/goals');
    } else {
      return;
    }
    // Sem isso, o mesmo toque voltaria a abrir a folha na próxima abertura do app
    Notifications.clearLastNotificationResponseAsync().catch((error) =>
      console.warn('[Lembretes] Não foi possível limpar o último toque:', error)
    );
  }, [response]);
}
