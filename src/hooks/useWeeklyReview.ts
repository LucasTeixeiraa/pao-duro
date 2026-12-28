import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { AppSettingsRepository, SETTING_KEYS } from '../db/repositories';
import { buildWeeklyReview, reviewWeek, shouldOfferReview } from '../domain/review/weeklyReview';
import { getTodayDateString } from '../utils/formatters';
import { useBooleanSetting } from './useBooleanSetting';

// O Início e a tela da revisão ficam em sincronia
type Listener = (doneEnd: string) => void;
const listeners = new Set<Listener>();

/** Fim da última semana revisada; undefined enquanto lê. */
function useDoneEnd() {
  const { db } = useDatabase();
  const [doneEnd, setDoneEnd] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    listeners.add(setDoneEnd);
    return () => {
      listeners.delete(setDoneEnd);
    };
  }, []);
  useEffect(() => {
    if (!db) return;
    let alive = true;
    AppSettingsRepository.get(db, SETTING_KEYS.weeklyReviewDoneEnd)
      .then((value) => {
        if (alive) setDoneEnd(value);
      })
      .catch((err) => console.warn('[Revisão] falha ao ler a última semana', err));
    return () => {
      alive = false;
    };
  }, [db]);
  return doneEnd;
}

/** Início: sugerir a revisão da semana? */
export function useWeeklyReviewOffer(): boolean {
  const { transactions } = useFinancial();
  const [enabled] = useBooleanSetting(SETTING_KEYS.weeklyReviewEnabled, true);
  const doneEnd = useDoneEnd();
  const today = getTodayDateString();
  return useMemo(
    () => enabled && doneEnd !== undefined && shouldOfferReview({ today, doneEnd, transactions }),
    [enabled, doneEnd, today, transactions]
  );
}

export function useWeeklyReview() {
  const { db } = useDatabase();
  const { transactions } = useFinancial();
  const today = getTodayDateString();
  const review = useMemo(() => buildWeeklyReview(transactions, today), [transactions, today]);
  const finish = useCallback(async () => {
    const { end } = reviewWeek(getTodayDateString());
    if (db) await AppSettingsRepository.set(db, SETTING_KEYS.weeklyReviewDoneEnd, end);
    listeners.forEach((fn) => fn(end));
  }, [db]);
  return { review, finish };
}
