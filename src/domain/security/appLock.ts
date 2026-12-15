/** Tempo em segundo plano tolerado antes de pedir a digital de novo (ex.: copiar um código no banco). */
export const APP_LOCK_GRACE_MS = 30_000;

/** Ao voltar do segundo plano, decide se o app deve pedir desbloqueio. */
export function shouldLockOnResume(
  enabled: boolean,
  backgroundedAt: number | null,
  now: number
): boolean {
  if (!enabled || backgroundedAt === null) return false;
  return now - backgroundedAt >= APP_LOCK_GRACE_MS;
}
