import { useSyncExternalStore } from 'react';

/** Pedido para lançar ou ignorar uma cobrança de conta fixa (aviso, widget, Início, Calendário…). */
export interface FixedLaunchRequest {
  fixedExpenseId: string;
  dueDate: string; // 'YYYY-MM-DD'
  /** Abre direto nas opções de ignorar */
  skip?: boolean;
}

let current: FixedLaunchRequest | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Abre a folha da conta fixa (montada uma vez, no layout das abas). */
export function requestFixedLaunch(request: FixedLaunchRequest): void {
  current = request;
  emit();
}

export function closeFixedLaunch(): void {
  current = null;
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useFixedLaunchRequest(): FixedLaunchRequest | null {
  return useSyncExternalStore(subscribe, () => current);
}
