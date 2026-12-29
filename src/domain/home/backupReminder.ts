/** De quanto em quanto tempo lembrar de baixar o backup em arquivo. */
export type BackupReminderFrequency = 'daily' | 'weekly' | 'off';

export const DEFAULT_BACKUP_REMINDER: BackupReminderFrequency = 'daily';

export const parseBackupReminder = (value: string | null): BackupReminderFrequency =>
  value === 'weekly' || value === 'off' ? value : DEFAULT_BACKUP_REMINDER;

export interface BackupReminderInput {
  frequency: BackupReminderFrequency;
  /** Hoje, AAAA-MM-DD local */
  today: string;
  /** Dia do último arquivo; sem arquivo, o do primeiro lançamento; `null` = nada lançado */
  since: string | null;
  /** Já houve algum arquivo */
  hasFile: boolean;
  /** Os dados mudaram desde o último arquivo */
  hasChanges: boolean;
  /** Dia em que a pessoa pediu para deixar para depois */
  snoozedDay: string | null;
}

const MIN_DAYS = { daily: 1, weekly: 7 } as const;
const DAY_MS = 86_400_000;

/** Dias entre duas datas civis. Em UTC, todo dia tem 24 horas. */
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** Se é hora de lembrar do backup em arquivo, e há quantos dias ele não é feito. */
export function backupReminder(input: BackupReminderInput): { days: number; hasFile: boolean } | null {
  const { frequency, today, since, hasFile, hasChanges, snoozedDay } = input;
  if (frequency === 'off' || !since || !hasChanges || snoozedDay === today) return null;
  const days = daysBetween(since, today);
  return days >= MIN_DAYS[frequency] ? { days, hasFile } : null;
}
