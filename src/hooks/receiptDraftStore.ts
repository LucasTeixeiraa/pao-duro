import { useSyncExternalStore } from 'react';
import type { ReceiptDraft } from '../domain/receipts/parseReceipt';

/** Rascunho vindo de um comprovante, à espera de o Lançar aplicar no formulário. */
let current: ReceiptDraft | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function requestReceiptDraft(draft: ReceiptDraft): void {
  current = draft;
  emit();
}

export function clearReceiptDraft(): void {
  current = null;
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useReceiptDraft(): ReceiptDraft | null {
  return useSyncExternalStore(subscribe, () => current);
}
