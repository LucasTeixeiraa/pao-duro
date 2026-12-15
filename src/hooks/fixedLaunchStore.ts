import { useSyncExternalStore } from 'react';

/** Pedido para lançar uma ocorrência de conta fixa (vem do aviso, do Início ou do Calendário). */
export interface FixedLaunchRequest {
  fixedExpenseId: string;
  dueDate: string; // 'YYYY-MM-DD'
}

let current: FixedLaunchRequest | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Abre a folha "Lançar conta fixa" (montada uma vez, no layout das abas). */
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
