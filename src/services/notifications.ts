/**
 * Serviço de notificações locais usando expo-notifications (SDK 58).
 * Docs: https://docs.expo.dev/versions/v58.0.0/sdk/notifications/
 */

import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { describeReminder, PlannedReminder } from '../domain/reminders/planReminders';

// Configurar comportamento padrão de notificações
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** Canais do Android (criar de novo é seguro: o sistema ignora se já existe). */
async function ensureChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Pão Duro',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#6366F1',
  });
  await Notifications.setNotificationChannelAsync('reminders', {
    name: 'Lembretes Diários',
    importance: AndroidImportance.DEFAULT,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#6366F1',
  });
  await Notifications.setNotificationChannelAsync('alerts', {
    name: 'Alertas de Orçamento',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 500, 250, 500],
    lightColor: '#F43F5E',
  });
}

/**
 * Solicita permissões de notificação ao usuário.
 * @returns true se permissão foi concedida, false caso contrário.
 */
export async function requestNotificationPermissions(): Promise<boolean> {
  try {
    await ensureChannels();
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    return finalStatus === 'granted';
  } catch (error) {
    console.error('[Notifications] Erro ao solicitar permissões:', error);
    return false;
  }
}

/** Tipos de aviso que `syncScheduledReminders` controla sozinho. */
const MANAGED_REMINDER_TYPES = ['due_date_reminder', 'fixed_expense_reminder', 'daily_reminder'];
const DAILY_REMINDER_ID = 'daily-reminder';

interface DesiredNotification {
  content: Notifications.NotificationContentInput;
  trigger: Notifications.NotificationTriggerInput;
  signature: string;
}

function toDesired(r: PlannedReminder): DesiredNotification {
  const { title, body } = describeReminder(r);
  const [y, m, d] = r.fireDate.split('-').map(Number);
  const signature = `${r.fireDate}|${r.hour}:${r.minute}|${title}|${body}`;
  const data =
    r.kind === 'fixed'
      ? { type: 'fixed_expense_reminder', fixedExpenseId: r.fixedExpenseId, dueDate: r.dueDate, signature }
      : { type: 'due_date_reminder', cardId: r.cardId, dueDate: r.dueDate, signature };
  return {
    signature,
    content: {
      title,
      body,
      data,
      ...(Platform.OS === 'android' && { channelId: r.kind === 'fixed' ? 'reminders' : 'default' }),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(y, m - 1, d, r.hour, r.minute),
    },
  };
}

export type ReminderSyncResult = 'ok' | 'no_permission';

/**
 * Deixa agendado exatamente o plano recebido (avisos de fixas e faturas e o
 * lembrete diário). O que já está agendado igual fica; o que saiu do plano ou
 * mudou é cancelado; o que falta é agendado. Rodar de novo não duplica nada.
 *
 * Só pede permissão quando `askPermission` (e o sistema ainda deixa perguntar).
 * Erros sobem para quem chamou.
 */
export async function syncScheduledReminders(
  reminders: PlannedReminder[],
  daily: boolean,
  askPermission: boolean
): Promise<ReminderSyncResult> {
  const perm = await Notifications.getPermissionsAsync();
  let granted = perm.status === 'granted';
  if (!granted && askPermission && perm.canAskAgain) {
    granted = (await Notifications.requestPermissionsAsync()).status === 'granted';
  }
  if (!granted) return 'no_permission';
  await ensureChannels();

  const desired = new Map<string, DesiredNotification>();
  for (const r of reminders) desired.set(r.id, toDesired(r));
  if (daily) {
    desired.set(DAILY_REMINDER_ID, {
      signature: 'daily|21:00',
      content: {
        title: '📒 Pão Duro',
        body: 'Não esqueça de registrar seus gastos de hoje!',
        data: { type: 'daily_reminder', signature: 'daily|21:00' },
        ...(Platform.OS === 'android' && { channelId: 'reminders' }),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 21, minute: 0 },
    });
  }

  const kept = new Set<string>();
  for (const n of await Notifications.getAllScheduledNotificationsAsync()) {
    const data = (n.content.data ?? {}) as Record<string, unknown>;
    if (typeof data.type !== 'string' || !MANAGED_REMINDER_TYPES.includes(data.type)) continue;
    const want = desired.get(n.identifier);
    if (want && want.signature === data.signature && !kept.has(n.identifier)) {
      kept.add(n.identifier);
    } else {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  }
  for (const [identifier, want] of desired) {
    if (kept.has(identifier)) continue;
    await Notifications.scheduleNotificationAsync({ identifier, content: want.content, trigger: want.trigger });
  }
  return 'ok';
}

/**
 * Cancela apenas notificações de um determinado tipo (sem apagar outros lembretes).
 */
export async function cancelScheduledByType(
  types: string[]
): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const notif of scheduled) {
      const notifType = (notif.content.data as Record<string, unknown>)?.type;
      if (typeof notifType === 'string' && types.includes(notifType)) {
        await Notifications.cancelScheduledNotificationAsync(notif.identifier);
      }
    }
  } catch (error) {
    console.error('[Notifications] Erro ao limpar notificações filtradas:', error);
  }
}

/**
 * Dispara imediatamente uma notificação de alerta de orçamento.
 * Chamado quando o uso de uma categoria ultrapassa 85%.
 * @param categoryName - Nome da categoria
 * @param usagePercent - Percentual de uso (0-100+)
 */
export async function scheduleBudgetAlert(
  categoryName: string,
  usagePercent: number
): Promise<void> {
  try {
    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) return;

    const roundedPercent = Math.round(usagePercent);
    const isOver = usagePercent >= 100;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: isOver
          ? `🚨 Orçamento Excedido — ${categoryName}`
          : `⚠️ Alerta de Orçamento — ${categoryName}`,
        body: isOver
          ? `Você ultrapassou 100% do orçamento de ${categoryName}. Atenção aos gastos!`
          : `Você usou ${roundedPercent}% do orçamento de ${categoryName} este mês.`,
        data: { type: 'budget_alert', categoryName, usagePercent },
        ...(Platform.OS === 'android' && { channelId: 'alerts' }),
      },
      trigger: null, // imediato
    });

    console.log(`[Notifications] Alerta de orçamento disparado para ${categoryName}: ${roundedPercent}%`);
  } catch (error) {
    console.error('[Notifications] Erro ao disparar alerta de orçamento:', error);
  }
}

/**
 * Cancela todas as notificações agendadas.
 */
export async function cancelAllNotifications(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    console.log('[Notifications] Todas as notificações canceladas.');
  } catch (error) {
    console.error('[Notifications] Erro ao cancelar notificações:', error);
  }
}

/**
 * Verifica a permissão sem pedir nada ao usuário (para avisos automáticos na
 * abertura do app). No Android garante o canal de alertas.
 */
export async function hasNotificationPermission(): Promise<boolean> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return false;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('alerts', {
        name: 'Alertas de Orçamento',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 500, 250, 500],
        lightColor: '#F43F5E',
      });
    }
    return true;
  } catch {
    return false;
  }
}

/** Agenda (substituindo a anterior) a notificação da previsão de fim de mês. */
export async function scheduleForecastAlert(title: string, body: string, date: Date): Promise<boolean> {
  try {
    if (!(await hasNotificationPermission())) return false;
    await cancelScheduledByType(['month_forecast']);
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: { type: 'month_forecast' },
        ...(Platform.OS === 'android' && { channelId: 'alerts' }),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
    });
    return true;
  } catch (error) {
    console.error('[Notifications] Erro ao agendar a previsão do mês:', error);
    return false;
  }
}
