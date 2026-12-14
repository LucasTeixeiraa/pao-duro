import { useCallback, useEffect, useState } from 'react';
import { useDatabase } from '../db/DatabaseContext';
import { AppSettingsRepository } from '../db/repositories';

// Telas montadas ao mesmo tempo (ex.: Início e Configurações) ficam em sincronia
type Listener = (value: boolean) => void;
const listeners = new Map<string, Set<Listener>>();

const notify = (key: string, value: boolean) => {
  listeners.get(key)?.forEach((fn) => fn(value));
};

/** Preferência liga/desliga guardada em app_settings (lê ao montar, grava ao mudar). */
export function useBooleanSetting(key: string, defaultValue: boolean) {
  const { db } = useDatabase();
  const [value, setValue] = useState(defaultValue);

  useEffect(() => {
    const set = listeners.get(key) ?? new Set<Listener>();
    set.add(setValue);
    listeners.set(key, set);
    return () => {
      set.delete(setValue);
    };
  }, [key]);

  useEffect(() => {
    if (!db) return;
    let cancelled = false;
    void AppSettingsRepository.getBool(db, key, defaultValue).then((stored) => {
      if (!cancelled) setValue(stored);
    });
    return () => {
      cancelled = true;
    };
  }, [db, key, defaultValue]);

  const update = useCallback(
    (next: boolean) => {
      notify(key, next);
      if (db) void AppSettingsRepository.setBool(db, key, next);
    },
    [db, key]
  );

  return [value, update] as const;
}
