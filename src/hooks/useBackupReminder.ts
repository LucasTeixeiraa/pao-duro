import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useDatabase } from '../db/DatabaseContext';
import { loadBackupReminderInput } from '../db/fileBackupMark';
import { AppSettingsRepository, SETTING_KEYS } from '../db/repositories';
import {
  BackupReminderFrequency,
  backupReminder,
  DEFAULT_BACKUP_REMINDER,
  parseBackupReminder,
} from '../domain/home/backupReminder';
import { getTodayDateString } from '../utils/formatters';

type Reminder = ReturnType<typeof backupReminder>;

/** Aviso de baixar o backup. Relê ao focar a tela e ao voltar para o app. */
export function useBackupReminder(): { reminder: Reminder; reload: () => void; snooze: () => void } {
  const { db } = useDatabase();
  const [reminder, setReminder] = useState<Reminder>(null);

  const reload = useCallback(() => {
    if (!db) return;
    loadBackupReminderInput(db)
      .then((input) => setReminder(backupReminder(input)))
      .catch((error) => console.warn('[backup] falha ao ler o lembrete:', error));
  }, [db]);

  useFocusEffect(reload);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') reload();
    });
    return () => sub.remove();
  }, [reload]);

  const snooze = () => {
    setReminder(null);
    if (db) void AppSettingsRepository.set(db, SETTING_KEYS.backupReminderSnoozedDay, getTodayDateString());
  };
  return { reminder, reload, snooze };
}

/** De quanto em quanto tempo lembrar (lê ao montar, grava ao mudar). */
export function useBackupReminderFrequency() {
  const { db } = useDatabase();
  const [frequency, setFrequency] = useState<BackupReminderFrequency>(DEFAULT_BACKUP_REMINDER);

  useEffect(() => {
    if (!db) return;
    let active = true;
    void AppSettingsRepository.get(db, SETTING_KEYS.backupReminderFrequency).then((stored) => {
      if (active) setFrequency(parseBackupReminder(stored));
    });
    return () => {
      active = false;
    };
  }, [db]);

  const choose = (next: BackupReminderFrequency) => {
    setFrequency(next);
    if (db) void AppSettingsRepository.set(db, SETTING_KEYS.backupReminderFrequency, next);
  };
  return [frequency, choose] as const;
}
