/** AES-256-GCM do sistema (Android/iOS), no mesmo formato de `coupleCrypto.ts`. */
import { aesDecryptAsync, aesEncryptAsync, AESEncryptionKey, AESSealedData, getRandomBytes } from 'expo-crypto';
import { base64ToBytes, bytesToBase64 } from './base64';
import { SealedText } from './coupleCrypto.types';

/** Chave AES-256 nova, em Base64. */
export function generateKey(): string {
  return bytesToBase64(getRandomBytes(32));
}

export async function encryptText(text: string, keyBase64: string): Promise<SealedText> {
  const key = await AESEncryptionKey.import(keyBase64, 'base64');
  const sealed = await aesEncryptAsync(new TextEncoder().encode(text), key);
  return {
    iv: await sealed.iv('base64'),
    ciphertext: await sealed.ciphertext({ includeTag: true, encoding: 'base64' }),
  };
}

/** Falha se a chave não for a mesma ou se o conteúdo foi alterado. */
export async function decryptText(sealed: SealedText, keyBase64: string): Promise<string> {
  const key = await AESEncryptionKey.import(keyBase64, 'base64');
  const data = AESSealedData.fromParts(base64ToBytes(sealed.iv), base64ToBytes(sealed.ciphertext), 16);
  return new TextDecoder().decode(await aesDecryptAsync(data, key, { output: 'bytes' }));
}
