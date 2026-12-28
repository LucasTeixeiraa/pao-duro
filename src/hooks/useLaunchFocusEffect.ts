import { RefObject, useCallback, useEffect } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { AmountInputHandle } from '../components/launch/AmountInput';
import { useDatabase } from '../db/DatabaseContext';
import { AppSettingsRepository, SETTING_KEYS } from '../db/repositories';

/** Tempo para a tela assentar depois de abrir pelo atalho */
const FOCUS_DELAY_MS = 250;

/**
 * Ao entrar na aba Lançar: data em "agora" e, se ativado em Ajustes, teclado
 * numérico aberto. Com a aba aberta, o horário mostrado acompanha o relógio.
 * Os atalhos do ícone e do widget (focus=1) sempre abrem o teclado, mesmo com a aba já aberta.
 */
export function useLaunchFocusEffect(
  amountRef: RefObject<AmountInputHandle | null>,
  focusParam: string | undefined,
  refreshDateToNow: () => void
) {
  const { db } = useDatabase();

  useEffect(() => {
    if (focusParam !== '1') return;
    // Vale uma vez: sem o parâmetro, o próximo toque no atalho dispara de novo
    router.setParams({ focus: undefined });
    setTimeout(() => amountRef.current?.focus(), FOCUS_DELAY_MS);
  }, [focusParam, amountRef]);

  useFocusEffect(
    useCallback(() => {
      refreshDateToNow();
      let cancelled = false;
      const autoOpen =
        !db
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
    }, [db, refreshDateToNow, amountRef])
  );
}
