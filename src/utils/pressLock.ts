/** Janela em que toques repetidos numa ação síncrona são ignorados. */
export const PRESS_DEBOUNCE_MS = 500;

/**
 * Trava síncrona contra toque duplo (um estado do React não basta: dois toques no
 * mesmo frame leem o valor antigo). Ação assíncrona: trava até a promise terminar,
 * com sucesso ou erro. Ação síncrona: trava por PRESS_DEBOUNCE_MS.
 * Retorna o que a ação retornou, para quem quiser aguardar ou tratar o erro.
 */
export function runWithPressLock<T>(
  lock: { current: boolean },
  action: () => T,
  debounceMs = PRESS_DEBOUNCE_MS
): T | undefined {
  if (lock.current) return undefined;
  lock.current = true;
  const release = () => {
    lock.current = false;
  };
  let result: T;
  try {
    result = action();
  } catch (err) {
    release();
    throw err;
  }
  if (result instanceof Promise) {
    return result.finally(release) as T;
  }
  setTimeout(release, debounceMs);
  return result;
}
