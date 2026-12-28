/**
 * AES-256-GCM pela Web Crypto: usado nos testes (Node) e na web. No celular o Metro escolhe
 * `coupleCrypto.native.ts`, porque o Hermes não tem `crypto`. Os dois usam o mesmo formato.
 */
import { base64ToBytes, bytesToBase64 } from './base64';
import { SealedText } from './coupleCrypto.types';

const importKey = (keyBase64: string, usage: 'encrypt' | 'decrypt') =>
  globalThis.crypto.subtle.importKey(
    'raw',
    base64ToBytes(keyBase64) as unknown as BufferSource,
    { name: 'AES-GCM' },
    false,
    [usage]
  );

/** Chave AES-256 nova, em Base64. */
export function generateKey(): string {
  return bytesToBase64(globalThis.crypto.getRandomValues(new Uint8Array(32)));
}

export async function encryptText(text: string, keyBase64: string): Promise<SealedText> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const sealed = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    await importKey(keyBase64, 'encrypt'),
    new TextEncoder().encode(text) as unknown as BufferSource
  );
  return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(sealed)) };
}

/** Falha se a chave não for a mesma ou se o conteúdo foi alterado. */
export async function decryptText(sealed: SealedText, keyBase64: string): Promise<string> {
  const plain = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(sealed.iv) as unknown as BufferSource },
    await importKey(keyBase64, 'decrypt'),
    base64ToBytes(sealed.ciphertext) as unknown as BufferSource
  );
  return new TextDecoder().decode(plain);
}
