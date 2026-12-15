import { SQLiteDatabase } from 'expo-sqlite';
import { appendDiagnostics, DiagnosticEntry } from '../../domain/notifications/diagnostics';
import { AppSettingsRepository, SETTING_KEYS } from './AppSettingsRepository';

/**
 * Gravador de Diagnóstico da captura de notificações (PR #5B). Guarda em
 * `app_settings`, só neste aparelho (fora do backup e do sync), os registros já
 * mascarados por `diagnose`. Desligado por padrão.
 */
export const NotificationDiagnosticsRepository = {
  isEnabled(db: SQLiteDatabase): Promise<boolean> {
    return AppSettingsRepository.getBool(db, SETTING_KEYS.notificationDiagnosticsEnabled, false);
  },

  setEnabled(db: SQLiteDatabase, enabled: boolean): Promise<void> {
    return AppSettingsRepository.setBool(db, SETTING_KEYS.notificationDiagnosticsEnabled, enabled);
  },

  /** Registros do mais novo para o mais antigo. Log ilegível conta como vazio. */
  async list(db: SQLiteDatabase): Promise<DiagnosticEntry[]> {
    const value = await AppSettingsRepository.get(db, SETTING_KEYS.notificationDiagnosticsLog);
    if (!value) return [];
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as DiagnosticEntry[]) : [];
    } catch {
      return [];
    }
  },

  async record(db: SQLiteDatabase, entries: DiagnosticEntry[]): Promise<void> {
    if (entries.length === 0) return;
    const next = appendDiagnostics(await this.list(db), entries);
    await AppSettingsRepository.set(db, SETTING_KEYS.notificationDiagnosticsLog, JSON.stringify(next));
  },

  clear(db: SQLiteDatabase): Promise<void> {
    return AppSettingsRepository.delete(db, SETTING_KEYS.notificationDiagnosticsLog);
  },
};
