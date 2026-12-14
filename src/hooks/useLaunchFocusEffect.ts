import { RefObject, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { AmountInputHandle } from '../components/launch/AmountInput';
import { useDatabase } from '../db/DatabaseContext';
import { AppSettingsRepository, SETTING_KEYS } from '../db/repositories';

/**
 * Ao entrar na aba Lançar: data em "agora" e, se ativado em Ajustes, teclado
 * numérico aberto. Com a aba aberta, o horário mostrado acompanha o relógio.
 */
export function useLaunchFocusEffect(
  amountRef: RefObject<AmountInputHandle | null>,
  focusParam: string | undefined,
  refreshDateToNow: () => void
) {
  const { db } = useDatabase();

  useFocusEffect(
    useCallback(() => {
      refreshDateToNow();
      let cancelled = false;
      // Atalho do ícone do app (focus=1) sempre abre o teclado
      const autoOpen =
        focusParam === '1' || !db
          ? Promise.resolve(true)
          : AppSettingsRepository.getBool(db, SETTING_KEYS.autoOpenAmountKeyboard, true);
      void autoOpen.then((open) => {
        if (open && !cancelled) requestAnimationFrame(() => amountRef.current?.focus());
      });
      const clock = setInterval(refreshDateToNow, 30_000);
      return () => {
        cancelled = true;
        clearInterval(clock);
      };
    }, [db, focusParam, refreshDateToNow, amountRef])
  );
}
