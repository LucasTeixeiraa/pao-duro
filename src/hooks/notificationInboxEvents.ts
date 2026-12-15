/**
 * Aviso de que a fila de notificações mudou (captura nova, aprovação, descarte),
 * para a tela da fila e o contador da Home recarregarem sem polling.
 */
type Listener = () => void;
const listeners = new Set<Listener>();

export function onInboxChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitInboxChanged(): void {
  listeners.forEach((listener) => listener());
}
