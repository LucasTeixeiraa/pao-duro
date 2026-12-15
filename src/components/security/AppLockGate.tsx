import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import { SQLiteDatabase } from 'expo-sqlite';
import { useDatabase } from '../../db/DatabaseContext';
import { AppSettingsRepository, SETTING_KEYS } from '../../db/repositories';
import { shouldLockOnResume } from '../../domain/security/appLock';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button } from '../ui';

type LockStatus = 'checking' | 'locked' | 'open';

/** Pede o desbloqueio do aparelho (digital, rosto ou PIN). */
export async function authenticateDevice(promptMessage: string): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: 'Cancelar',
    disableDeviceFallback: false,
  });
  return result.success;
}

/** Diz se o aparelho tem algum bloqueio de tela (digital, rosto ou PIN) configurado. */
export async function hasDeviceLock(): Promise<boolean> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  return level !== LocalAuthentication.SecurityLevel.NONE;
}

/** Trava ligada e o aparelho ainda tem digital/PIN (se o PIN foi removido, não tranca o usuário fora). */
async function readLockEnabled(db: SQLiteDatabase): Promise<boolean> {
  const enabled = await AppSettingsRepository.getBool(db, SETTING_KEYS.appLockEnabled, false);
  return enabled && (await hasDeviceLock());
}

/**
 * Cobre o app com a tela de bloqueio ao abrir e ao voltar do segundo plano
 * (depois da carência), quando "Bloquear com digital" está ligado em Ajustes.
 */
export const AppLockGate: React.FC = () => {
  const { db } = useDatabase();
  const [status, setStatus] = useState<LockStatus>('checking');
  const backgroundedAt = useRef<number | null>(null);
  const prompting = useRef(false);

  const unlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    try {
      if (await authenticateDevice('Desbloquear o Pão Duro')) setStatus('open');
    } finally {
      prompting.current = false;
    }
  }, []);

  useEffect(() => {
    if (!db) return;
    let cancelled = false;
    void readLockEnabled(db).then((enabled) => {
      if (cancelled) return;
      setStatus(enabled ? 'locked' : 'open');
      if (enabled) void unlock();
    });
    return () => {
      cancelled = true;
    };
  }, [db, unlock]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      // O próprio diálogo de digital deixa o app "inactive": só conta o segundo plano de verdade
      if (state === 'background') {
        backgroundedAt.current = Date.now();
        return;
      }
      if (state !== 'active' || !db) return;
      const since = backgroundedAt.current;
      backgroundedAt.current = null;
      void readLockEnabled(db).then((enabled) => {
        if (shouldLockOnResume(enabled, since, Date.now())) {
          setStatus('locked');
          void unlock();
        }
      });
    });
    return () => sub.remove();
  }, [db, unlock]);

  if (status === 'open') return null;

  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      {status === 'locked' ? (
        <View style={styles.content}>
          <Ionicons name="lock-closed" size={48} color={colors.primary} />
          <Text style={styles.title}>Pão Duro bloqueado</Text>
          <Text style={styles.subtitle}>Use a digital ou o PIN do celular para ver suas finanças.</Text>
          <Button label="Desbloquear" icon="finger-print" onPress={() => void unlock()} />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
    zIndex: 1000,
    elevation: 1000,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
    gap: spacing[6],
    paddingHorizontal: spacing[12],
  },
  title: {
    ...typography.text.screenTitle,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.text.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});

/**
 * Liga ou desliga o bloqueio. Ligar e desligar pedem o desbloqueio antes, para
 * ninguém desligar a trava com o celular de outra pessoa na mão.
 */
export async function toggleAppLock(next: boolean, save: (value: boolean) => void): Promise<void> {
  if (next && !(await hasDeviceLock())) {
    Alert.alert(
      'Sem bloqueio de tela',
      'Cadastre uma digital ou um PIN nas configurações do celular para usar esta opção.'
    );
    return;
  }
  const ok = await authenticateDevice(next ? 'Confirme para ligar o bloqueio' : 'Confirme para desligar o bloqueio');
  if (ok) save(next);
}
