import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useDatabase } from '../db/DatabaseContext';
import { AppSettingsRepository, SETTING_KEYS } from '../db/repositories';
import { backupState, BackupKind } from '../domain/home/backupState';

/** Há quanto tempo foi o último backup. Relê ao focar a tela; não fala com a conta Google. */
export function useBackupState(): { kind: BackupKind; days: number | null } {
  const { db } = useDatabase();
  const [state, setState] = useState<{ kind: BackupKind; days: number | null }>({ kind: 'none', days: null });

  useFocusEffect(
    useCallback(() => {
      if (!db) return;
      let active = true;
      Promise.all([
        AppSettingsRepository.get(db, SETTING_KEYS.lastCloudBackupDate),
        AppSettingsRepository.get(db, SETTING_KEYS.lastFileBackupDate),
      ])
        .then((dates) => {
          if (active) setState(backupState(dates, Date.now()));
        })
        .catch((error) => console.warn('[backup] falha ao ler o estado:', error));
      return () => {
        active = false;
      };
    }, [db])
  );

  return state;
}
