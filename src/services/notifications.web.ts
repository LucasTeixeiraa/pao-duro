import type * as Native from './notifications';

/**
 * A versão web não avisa com o app fechado: sem servidor, o navegador não agenda nada.
 * As funções existem para o resto do app não precisar saber disso.
 */
export type { ReminderSyncResult } from './notifications';

export const requestNotificationPermissions: typeof Native.requestNotificationPermissions = async () => false;
export const hasNotificationPermission: typeof Native.hasNotificationPermission = async () => false;
export const syncScheduledReminders: typeof Native.syncScheduledReminders = async () => 'no_permission';
export const cancelScheduledByType: typeof Native.cancelScheduledByType = async () => {};
export const cancelAllNotifications: typeof Native.cancelAllNotifications = async () => {};
export const scheduleBudgetAlert: typeof Native.scheduleBudgetAlert = async () => false;
export const scheduleForecastAlert: typeof Native.scheduleForecastAlert = async () => false;
