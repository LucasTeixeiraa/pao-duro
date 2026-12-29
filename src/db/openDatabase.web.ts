import * as SQLite from 'expo-sqlite';
import type * as Native from './openDatabase';
import { takeTabLock } from './tabLock';

const RETRY_MS = 200;
const GIVE_UP_MS = 6000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Navegador antigo ou janela anônima: não há onde guardar o banco. */
async function assertStorage(): Promise<void> {
  try {
    await navigator.storage.getDirectory();
  } catch {
    throw new Error(
      'Este navegador não deixa guardar seus dados. Saia da janela anônima ou atualize o navegador e tente de novo.'
    );
  }
}

/**
 * Espera a vez desta aba e abre o banco. Logo depois de recarregar, a página anterior ainda
 * segura os arquivos por um instante, então a abertura tenta de novo.
 */
export const openAppDatabase: typeof Native.openAppDatabase = async (name) => {
  await assertStorage();
  await takeTabLock();
  const giveUpAt = Date.now() + GIVE_UP_MS;
  for (;;) {
    try {
      return await SQLite.openDatabaseAsync(name);
    } catch (error) {
      if (!/access handle/i.test(String(error))) throw error;
      if (Date.now() > giveUpAt) {
        throw new Error('Seus dados estão abertos em outra aba ou janela. Feche a outra e tente de novo.');
      }
      await sleep(RETRY_MS);
    }
  }
};
