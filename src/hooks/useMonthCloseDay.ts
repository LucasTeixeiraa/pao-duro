import { useCallback, useEffect, useState } from 'react';
import { useDatabase } from '../db/DatabaseContext';
import { AppSettingsRepository } from '../db/repositories';
import {
  DEFAULT_MONTH_CLOSE_DAY,
  MONTH_CLOSE_DAY_KEY,
  MonthCloseDay,
  parseMonthCloseDay,
} from '../domain/closures';

// Início, Ajustes e a tela de fechamento ficam em sincronia
type Listener = (value: MonthCloseDay) => void;
const listeners = new Set<Listener>();

export const describeMonthCloseDay = (value: MonthCloseDay): string =>
  value === 'last_business_day' ? 'Último dia útil' : `Dia ${value}`;

/** Dia de fechamento do mês (app_settings.month_close_day). Padrão: último dia útil. */
export function useMonthCloseDay() {
  const { db } = useDatabase();
  const [value, setValue] = useState<MonthCloseDay>(DEFAULT_MONTH_CLOSE_DAY);

  useEffect(() => {
    listeners.add(setValue);
    return () => {
      listeners.delete(setValue);
    };
  }, []);

  useEffect(() => {
    if (!db) return;
    let cancelled = false;
    void AppSettingsRepository.get(db, MONTH_CLOSE_DAY_KEY)
      .then((raw) => {
        if (!cancelled) setValue(parseMonthCloseDay(raw));
      })
      .catch((err) => console.warn('[Fechamento] Falha ao ler o dia de fechamento', err));
    return () => {
      cancelled = true;
    };
  }, [db]);

  const update = useCallback(
    (next: MonthCloseDay) => {
      listeners.forEach((fn) => fn(next));
      if (db) void AppSettingsRepository.set(db, MONTH_CLOSE_DAY_KEY, String(next));
    },
    [db]
  );

  return [value, update] as const;
}
