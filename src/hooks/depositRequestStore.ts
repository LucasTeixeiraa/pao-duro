import { useSyncExternalStore } from 'react';

/**
 * Pedido para abrir o Guardar de uma caixinha (vem do aviso de aporte ou da
 * pergunta depois do salário). O Planejar consome e limpa o pedido.
 */
let current: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function requestDeposit(goalId: string): void {
  current = goalId;
  emit();
}

export function clearDepositRequest(): void {
  current = null;
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useDepositRequest(): string | null {
  return useSyncExternalStore(subscribe, () => current);
}
