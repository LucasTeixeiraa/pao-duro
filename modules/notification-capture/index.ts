/**
 * Ponte JS do módulo nativo de captura de notificações (só Android).
 * Fora do Android, ou num build sem o módulo (Expo Go), tudo vira no-op.
 */
import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import type { RawNotification } from '../../src/domain/notifications/types';

interface NotificationCaptureNative {
  isPermissionGranted(): boolean;
  openPermissionSettings(): void;
  setAllowedPackages(packages: string[]): void;
  drain(): Promise<RawNotification[]>;
  addListener(event: 'onCaptured', listener: () => void): EventSubscription;
}

const native = requireOptionalNativeModule<NotificationCaptureNative>('NotificationCapture');

export const isCaptureAvailable = native != null;

export function isPermissionGranted(): boolean {
  return native?.isPermissionGranted() ?? false;
}

export function openPermissionSettings(): void {
  native?.openPermissionSettings();
}

export function setAllowedPackages(packages: string[]): void {
  native?.setAllowedPackages(packages);
}

/** Lê e esvazia o buffer nativo. */
export async function drain(): Promise<RawNotification[]> {
  return native ? native.drain() : [];
}

export function addCapturedListener(listener: () => void): EventSubscription | null {
  return native ? native.addListener('onCaptured', listener) : null;
}
