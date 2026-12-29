import { SQLiteDatabase } from 'expo-sqlite';
import { BackupReminderInput, parseBackupReminder } from '../domain/home/backupReminder';
import { stableHash } from '../domain/notifications/hash';
import { getLocalDateISO } from '../utils/formatters';
import { AppSettingsRepository, SETTING_KEYS } from './repositories';

/** Tabelas pequenas: entram inteiras na conta, então qualquer edição aparece. */
const SMALL_TABLES = [
  'accounts',
  'categories',
  'category_subcategories',
  'payment_methods',
  'credit_cards',
  'savings_goals',
  'fixed_expenses',
  'fixed_expense_skips',
  'invoice_payments',
  'category_rules',
  'tags',
  'closures',
  'couple_goals',
  'couple_split_rules',
  'house_budgets',
  'spending_events',
] as const;

/**
 * Resumo do conteúdo do banco: muda quando algo que vai no backup muda. As preferências
 * (`app_settings`) ficam de fora, porque o app grava nelas sozinho.
 */
async function dataSignature(db: SQLiteDatabase): Promise<string> {
  const parts: unknown[] = await db.getAllAsync(
    `SELECT COUNT(*) AS n, MAX(COALESCE(updated_at, created_at)) AS last, SUM(amount) AS total,
            (SELECT COUNT(*) FROM transaction_tags) AS tags
     FROM transactions`
  );
  for (const table of SMALL_TABLES) parts.push(await db.getAllAsync(`SELECT * FROM ${table}`));
  return stableHash(JSON.stringify(parts));
}

interface FileBackupMark {
  signature: string;
  /** Dia (AAAA-MM-DD local) em que o arquivo tinha tudo */
  day: string;
}

function parseMark(raw: string | null): FileBackupMark | null {
  try {
    const mark = JSON.parse(raw ?? 'null') as Partial<FileBackupMark> | null;
    return mark?.signature && mark.day ? { signature: mark.signature, day: mark.day } : null;
  } catch {
    return null;
  }
}

/** Há um arquivo com tudo o que está no banco agora: acabou de ser baixado, ou de ser restaurado. */
export async function markFileBackup(db: SQLiteDatabase, now = new Date()): Promise<void> {
  const mark: FileBackupMark = { signature: await dataSignature(db), day: getLocalDateISO(now) };
  await AppSettingsRepository.set(db, SETTING_KEYS.fileBackupMark, JSON.stringify(mark));
}

/** O que a regra do aviso (`backupReminder`) precisa saber do banco. */
export async function loadBackupReminderInput(db: SQLiteDatabase, now = new Date()): Promise<BackupReminderInput> {
  const mark = parseMark(await AppSettingsRepository.get(db, SETTING_KEYS.fileBackupMark));
  const first = await db.getFirstAsync<{ at: number | null }>('SELECT MIN(created_at) AS at FROM transactions');
  const hasEntries = Boolean(first?.at);
  return {
    frequency: parseBackupReminder(await AppSettingsRepository.get(db, SETTING_KEYS.backupReminderFrequency)),
    today: getLocalDateISO(now),
    since: first?.at ? (mark?.day ?? getLocalDateISO(new Date(first.at))) : null,
    hasFile: mark !== null,
    hasChanges: hasEntries && (await dataSignature(db)) !== mark?.signature,
    snoozedDay: await AppSettingsRepository.get(db, SETTING_KEYS.backupReminderSnoozedDay),
  };
}
