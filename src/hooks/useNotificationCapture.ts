import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import {
  addCapturedListener,
  drain,
  isCaptureAvailable,
  setAllowedPackages,
} from '../../modules/notification-capture';
import { useDatabase } from '../db/DatabaseContext';
import { NotificationInboxRepository } from '../db/repositories';
import { allowedPackages } from '../domain/notifications/institutions';
import type { RawNotification } from '../domain/notifications/types';

/**
 * Modo de teste: aceita notificações do `adb shell cmd notification post`
 * (pacote com.android.shell, título com prefixo "[nubank]" etc.).
 */
export const NOTIFICATION_TEST_MODE =
  __DEV__ || process.env.EXPO_PUBLIC_NOTIFICATION_SHELL_TEST === '1';

/**
 * Ponte mínima do PR #5A: esvazia o buffer nativo e manda para a fila
 * (`notification_inbox`) ao abrir o app, ao voltar para ele e a cada captura
 * com o app aberto. A UI da fila fica no PR #5B.
 */
export function useNotificationCapture(): void {
  const { db, isReady } = useDatabase();
  const running = useRef(false);
  const rerun = useRef(false);
  /** Lidas do buffer que ainda não entraram na fila (falha na ingestão): tentadas de novo. */
  const carry = useRef<RawNotification[]>([]);

  useEffect(() => {
    if (!isCaptureAvailable || !db || !isReady) return;
    let active = true;
    setAllowedPackages(allowedPackages(NOTIFICATION_TEST_MODE));

    const run = async () => {
      // Uma ingestão por vez: withTransactionAsync não aninha.
      if (running.current) {
        rerun.current = true;
        return;
      }
      running.current = true;
      try {
        do {
          rerun.current = false;
          const raws = [...carry.current, ...(await drain())];
          carry.current = [];
          if (raws.length === 0 || !active) {
            carry.current = raws;
            continue;
          }
          try {
            const summary = await NotificationInboxRepository.ingest(db, raws, {
              testMode: NOTIFICATION_TEST_MODE,
            });
            if (NOTIFICATION_TEST_MODE) {
              console.log('[captura] fila de notificações:', JSON.stringify(summary));
            }
          } catch (error) {
            carry.current = raws;
            console.warn('[captura] falha ao gravar notificações na fila:', error);
          }
        } while (rerun.current && active);
      } catch (error) {
        console.warn('[captura] falha ao ler o buffer de notificações:', error);
      } finally {
        running.current = false;
      }
    };

    void run();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void run();
    });
    const captured = addCapturedListener(() => void run());

    return () => {
      active = false;
      appState.remove();
      captured?.remove();
    };
  }, [db, isReady]);
}
