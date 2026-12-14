/**
 * Serviço de notificações locais usando expo-notifications (SDK 58).
 * Docs: https://docs.expo.dev/versions/v58.0.0/sdk/notifications/
 */

import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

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

/**
 * Solicita permissões de notificação ao usuário.
 * @returns true se permissão foi concedida, false caso contrário.
 */
export async function requestNotificationPermissions(): Promise<boolean> {
  try {
    if (Platform.OS === 'android') {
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

/**
 * Agenda uma notificação local X dias antes do vencimento da fatura do cartão.
 */
export async function scheduleDueDateReminder(
  cardName: string,
  dueDate: Date,
  amount: number,
  daysBefore: number = 2
): Promise<void> {
  try {
    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) return;

    const reminderDate = new Date(dueDate);
    reminderDate.setDate(reminderDate.getDate() - Math.max(0, daysBefore));
    reminderDate.setHours(9, 0, 0, 0);

    if (reminderDate <= new Date()) return;


    const formattedDate = dueDate.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    });

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `💳 Vencimento Próximo — ${cardName}`,
        // Sem valores: a notificação aparece na tela de bloqueio
        body: `A fatura do cartão ${cardName} vence em ${formattedDate}. Abra o app para ver o valor.`,
        data: { type: 'due_date_reminder', cardName },
        ...(Platform.OS === 'android' && { channelId: 'default' }),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: reminderDate,
      },
    });
  } catch (error) {
    console.error('[Notifications] Erro ao agendar lembrete de vencimento:', error);
  }
}

/**
 * Agenda uma notificação local para conta fixa próxima do vencimento.
 */
export async function scheduleFixedExpenseReminder(
  title: string,
  dueDate: Date,
  amount: number,
  daysBefore: number = 2
): Promise<void> {
  try {
    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) return;

    const reminderDate = new Date(dueDate);
    reminderDate.setDate(reminderDate.getDate() - Math.max(0, daysBefore));
    reminderDate.setHours(9, 15, 0, 0);

    if (reminderDate <= new Date()) return;


    const formattedDate = dueDate.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    });

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `📅 Conta Fixa — ${title}`,
        // Sem valores: a notificação aparece na tela de bloqueio
        body: `${title} vence em ${formattedDate}.`,
        data: { type: 'fixed_expense_reminder', title },
        ...(Platform.OS === 'android' && { channelId: 'reminders' }),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: reminderDate,
      },
    });
  } catch (error) {
    console.error('[Notifications] Erro ao agendar lembrete de conta fixa:', error);
  }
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
 * Agenda um lembrete diário às 21:00 para o usuário registrar seus gastos.
 */
export async function scheduleDailyReminder(): Promise<void> {
  try {
    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) return;

    // Cancelar lembrete diário anterior se existir
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const existing = scheduled.filter(
      (n) => (n.content.data as Record<string, unknown>)?.type === 'daily_reminder'
    );
    for (const notif of existing) {
      await Notifications.cancelScheduledNotificationAsync(notif.identifier);
    }

    // Agendar novo lembrete diário às 21:00
    await Notifications.scheduleNotificationAsync({
      content: {
        title: '📒 Pão Duro',
        body: 'Não esqueça de registrar seus gastos de hoje!',
        data: { type: 'daily_reminder' },
        ...(Platform.OS === 'android' && { channelId: 'reminders' }),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 21,
        minute: 0,
      },
    });

    console.log('[Notifications] Lembrete diário agendado para 21:00');
  } catch (error) {
    console.error('[Notifications] Erro ao agendar lembrete diário:', error);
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
