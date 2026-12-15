/**
 * Ponte JS do ditado (só Android). Fora do Android, ou num build sem o
 * módulo (Expo Go), fica indisponível.
 */
import { requireOptionalNativeModule } from 'expo';

interface VoiceInputNative {
  isAvailable(): boolean;
  listen(prompt: string): Promise<string | null>;
}

const native = requireOptionalNativeModule<VoiceInputNative>('VoiceInput');

export function isVoiceInputAvailable(): boolean {
  try {
    return native?.isAvailable() ?? false;
  } catch {
    return false;
  }
}

/** Abre o ditado do sistema. Devolve o texto falado, ou null se cancelado. */
export function listen(prompt: string): Promise<string | null> {
  if (!native) return Promise.reject(new Error('Ditado indisponível neste build'));
  return native.listen(prompt);
}
