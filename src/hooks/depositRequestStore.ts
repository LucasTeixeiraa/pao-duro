import { useSyncExternalStore } from 'react';

/**
 * Pedido para abrir o Guardar ou o Resgatar de uma caixinha, vindo do aviso de
 * aporte, da pergunta depois do salário ou da dica depois de lançar uma fixa
 * provisionada. O Planejar consome e limpa o pedido; nada é movido sem confirmação.
 */
export interface VaultRequest {
  kind: 'deposit' | 'withdraw';
  goalId: string;
  /** Valor sugerido para o Resgatar (o Guardar calcula o que falta no mês) */
  cents?: number;
}

let current: VaultRequest | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function requestDeposit(goalId: string): void {
  current = { kind: 'deposit', goalId };
  emit();
}

export function requestWithdraw(goalId: string, cents: number): void {
  current = { kind: 'withdraw', goalId, cents };
  emit();
}

export function clearVaultRequest(): void {
  current = null;
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useVaultRequest(): VaultRequest | null {
  return useSyncExternalStore(subscribe, () => current);
}
