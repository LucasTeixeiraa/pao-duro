import { useNotificationCapture } from '../../hooks/useNotificationCapture';

/** Liga a captura de notificações ao banco. Não desenha nada. */
export function NotificationCaptureBridge(): null {
  useNotificationCapture();
  return null;
}
