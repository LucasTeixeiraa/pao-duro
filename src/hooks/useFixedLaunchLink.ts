import { useEffect } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { requestFixedLaunch } from './fixedLaunchStore';

/** Toque numa conta do widget (`dashboard?fixed=<id>&due=<data>`): abre a folha de lançar ou ignorar. */
export function useFixedLaunchLink(): void {
  const { fixed, due } = useLocalSearchParams<{ fixed?: string; due?: string }>();
  useEffect(() => {
    if (!fixed || !due) return;
    if (/^\d{4}-\d{2}-\d{2}$/.test(due)) requestFixedLaunch({ fixedExpenseId: fixed, dueDate: due });
    // Já aberto: limpa, para o mesmo toque valer de novo depois
    router.setParams({ fixed: undefined, due: undefined });
  }, [fixed, due]);
}
