/**
 * Ponte JS do módulo de comprovantes (só Android). Fora do Android, ou num
 * build sem o módulo (Expo Go), tudo vira no-op.
 */
import { requireOptionalNativeModule, type EventSubscription } from 'expo';

export interface SharedPayload {
  mimeType: string;
  uri: string | null;
  text: string | null;
}

interface ReceiptImportNative {
  takeShared(): SharedPayload | null;
  recognizeText(uri: string, mimeType: string): Promise<string>;
  addListener(event: 'onShare', listener: () => void): EventSubscription;
}

const native = requireOptionalNativeModule<ReceiptImportNative>('ReceiptImport');

export const isReceiptImportAvailable = native != null;

/** Comprovante compartilhado ainda não lido (consome: a segunda chamada devolve null). */
export function takeShared(): SharedPayload | null {
  return native?.takeShared() ?? null;
}

export function recognizeText(uri: string, mimeType: string): Promise<string> {
  if (!native) return Promise.reject(new Error('OCR indisponível neste build'));
  return native.recognizeText(uri, mimeType);
}

export function addShareListener(listener: () => void): EventSubscription | null {
  return native?.addListener('onShare', listener) ?? null;
}
