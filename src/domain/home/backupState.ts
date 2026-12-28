export type BackupKind = 'ok' | 'old' | 'none';

const DAY_MS = 86_400_000;
/** Depois de uma semana, perder o celular já custa lançamentos demais */
const OLD_AFTER_DAYS = 7;

/** Estado do backup pelo mais recente (Drive ou arquivo), a partir das datas gravadas. */
export function backupState(dates: (string | null)[], now: number): { kind: BackupKind; days: number | null } {
  const times = dates.map((d) => (d ? Date.parse(d) : NaN)).filter((t) => Number.isFinite(t));
  if (times.length === 0) return { kind: 'none', days: null };
  const days = Math.max(0, Math.floor((now - Math.max(...times)) / DAY_MS));
  return { kind: days > OLD_AFTER_DAYS ? 'old' : 'ok', days };
}
