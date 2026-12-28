/** Texto cifrado com AES-256-GCM. `ciphertext` leva os 16 bytes de autenticação no fim. */
export interface SealedText {
  iv: string; // Base64, 12 bytes
  ciphertext: string; // Base64
}
