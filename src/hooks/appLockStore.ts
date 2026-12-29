import { useSyncExternalStore } from 'react';
import { isWeb } from '../constants/platform';

/** `checking`: ainda lendo se o bloqueio está ligado; nada aparece antes disso. */
export type AppLockStatus = 'checking' | 'locked' | 'open';

// Na web não há bloqueio, então nada precisa esperar por ele
let status: AppLockStatus = isWeb ? 'open' : 'checking';
let unlock: () => void = () => {};
const listeners = new Set<() => void>();

/** Só o `AppLockGate` muda o estado. As folhas leem, porque abrem por cima dele. */
export function setAppLockStatus(next: AppLockStatus): void {
  if (next === status) return;
  status = next;
  listeners.forEach((l) => l());
}

export function setAppUnlockHandler(handler: () => void): void {
  unlock = handler;
}

export const requestAppUnlock = (): void => unlock();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useAppLockStatus(): AppLockStatus {
  return useSyncExternalStore(subscribe, () => status);
}
