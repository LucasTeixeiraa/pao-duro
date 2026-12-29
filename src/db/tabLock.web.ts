import { useSyncExternalStore } from 'react';
import type * as Native from './tabLock';

/**
 * Uma aba por vez: o SQLite do navegador trava os arquivos do banco, e a segunda aba não abriria.
 * Ela espera aqui e assume sozinha quando a primeira fecha, ou na hora, com "Usar aqui".
 */
const LOCK_NAME = 'pao-duro-banco';
/** Ao recarregar, a página antiga demora um instante para sair: só avisa se passar disso */
const NOTICE_DELAY_MS = 1200;

let elsewhere = false;
const listeners = new Set<() => void>();
const setElsewhere = (next: boolean) => {
  elsewhere = next;
  listeners.forEach((l) => l());
};

let mine: Promise<void> | null = null;
let grant = () => {};
let queued: AbortController | null = null;

function request(options: LockOptions): void {
  let acquired = false;
  navigator.locks
    .request(LOCK_NAME, options, () => {
      acquired = true;
      queued = null;
      setElsewhere(false);
      grant();
      // Segura a vez até a aba fechar
      return new Promise<void>(() => {});
    })
    .catch(() => {
      // Outra aba tomou a vez: recarregar solta os arquivos do banco e volta para a fila
      if (acquired) window.location.reload();
    });
}

export const takeTabLock: typeof Native.takeTabLock = () => {
  if (!navigator.locks) return Promise.resolve();
  if (!mine) {
    mine = new Promise((resolve) => {
      grant = resolve;
    });
    queued = new AbortController();
    request({ signal: queued.signal });
    setTimeout(() => {
      if (queued) setElsewhere(true);
    }, NOTICE_DELAY_MS);
  }
  return mine;
};

/** "Usar aqui": toma a vez da outra aba, que recarrega e passa a esperar. */
export const takeOverTab: typeof Native.takeOverTab = () => {
  queued?.abort();
  request({ steal: true });
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useOpenElsewhere: typeof Native.useOpenElsewhere = () =>
  useSyncExternalStore(
    subscribe,
    () => elsewhere,
    () => false
  );
