import { useState } from 'react';

interface Snapshot<T> {
  value: T | null;
  seq: number;
  open: boolean;
}

/**
 * Para folhas de edição controladas por "o item em edição" (null = fechada). Guarda o último item
 * enquanto a folha se fecha: desmontá-la ainda visível deixava o diálogo do Android preso.
 * `seq` muda a cada abertura; use como `key` para o formulário nascer limpo.
 */
export function useOpenSnapshot<T>(value: T | null, visible: boolean): Snapshot<T> {
  const open = visible && value !== null;
  const [shown, setShown] = useState<Snapshot<T>>({ value: null, seq: 0, open: false });
  // Ajuste de estado na renderização (padrão do React para "acompanhar a prop")
  if (open !== shown.open) {
    setShown((prev) => (open ? { value, seq: prev.seq + 1, open: true } : { ...prev, open: false }));
  }
  return shown;
}
