import { useCallback, useState } from 'react';

interface SheetState<T> {
  visible: boolean;
  payload: T | null;
  /** Muda a cada abertura: use como `key` para a folha nascer com o formulário limpo */
  seq: number;
}

/**
 * Controla uma folha (ModalSheet) com um dado opcional (ex.: o item em edição).
 * Ao fechar, o dado é mantido até a próxima abertura para o conteúdo não sumir
 * durante a animação.
 */
export function useSheet<T = true>() {
  const [state, setState] = useState<SheetState<T>>({ visible: false, payload: null, seq: 0 });

  const open = useCallback(
    (payload?: T) =>
      setState((prev) => ({ visible: true, payload: payload ?? null, seq: prev.seq + 1 })),
    []
  );
  const close = useCallback(() => setState((prev) => ({ ...prev, visible: false })), []);

  return { visible: state.visible, payload: state.payload, sheetKey: state.seq, open, close };
}
