/**
 * Normaliza texto para comparar e buscar: minúsculas, sem acentos e com espaços simples.
 * Ex.: "  Água  Mineral " → "agua mineral".
 */
export function normalizeText(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Primeiro item repetido de uma lista (comparação sem acento/maiúsculas), ou null. */
export function findDuplicate(values: string[]): string | null {
  const seen = new Set<string>();
  for (const value of values) {
    const key = normalizeText(value);
    if (seen.has(key)) return value.trim();
    seen.add(key);
  }
  return null;
}
