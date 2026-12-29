import { SQLiteDatabase } from 'expo-sqlite';

/** Chaves de preferências do usuário guardadas em app_settings. */
export const SETTING_KEYS = {
  /** Abrir o teclado numérico do valor ao entrar em Lançar (padrão: sim) */
  autoOpenAmountKeyboard: 'auto_open_amount_keyboard',
  /** Primeiro uso guiado já feito ou pulado */
  firstRunDone: 'first_run_done',
  /** Fim ("AAAA-MM-DD") da última semana revisada */
  weeklyReviewDoneEnd: 'weekly_review_done_end',
  /** Sugerir a revisão da semana no Início (padrão: sim) */
  weeklyReviewEnabled: 'weekly_review_enabled',
  /** Último aviso da previsão de fim de mês (JSON: mês, riscos, horário) */
  forecastAlertState: 'forecast_alert_state',
  /** Último mês ("YYYY-MM") cujo relatório PDF foi enviado ao Drive */
  monthlyReportExportedMonth: 'monthly_report_exported_month',
  /** Mostrar o saldo do Início já descontando as faturas a pagar (padrão: não) */
  discountInvoicesFromBalance: 'discount_invoices_from_balance',
  /** Gravador de Diagnóstico da captura de notificações ligado (padrão: não; só do aparelho) */
  notificationDiagnosticsEnabled: 'notification_diagnostics_enabled',
  /** Registros do Gravador de Diagnóstico, já mascarados (JSON; só do aparelho) */
  notificationDiagnosticsLog: 'notification_diagnostics_log',
  /** Alerta de teto do orçamento a 80% e 100% (padrão: sim) */
  budgetAlertsEnabled: 'notif_budget_alert',
  /** Alertas de teto já enviados no mês (JSON: mês e chaves `categoria:nível`; só do aparelho) */
  budgetAlertsSent: 'budget_alerts_sent',
  /** Pedir digital/PIN do aparelho ao abrir o app (padrão: não; só do aparelho) */
  appLockEnabled: 'app_lock_enabled',
  /** Cópias do banco feitas antes de atualizar (JSON; só do aparelho) */
  preUpdateCopies: 'pre_update_copies',
  /** Último backup no Drive (ISO) */
  lastCloudBackupDate: 'last_cloud_backup_date',
  /** Último backup salvo em arquivo (ISO; só do aparelho) */
  lastFileBackupDate: 'last_file_backup_date',
  /** Conteúdo e dia do último arquivo de backup, para saber se algo mudou (JSON; só do aparelho) */
  fileBackupMark: 'file_backup_mark',
  /** Lembrar do backup em arquivo, na web: 'daily' (padrão), 'weekly' ou 'off' (só do aparelho) */
  backupReminderFrequency: 'backup_reminder_frequency',
  /** Dia (AAAA-MM-DD) em que a pessoa adiou esse lembrete (só do aparelho) */
  backupReminderSnoozedDay: 'backup_reminder_snoozed_day',
  /** Como a casa funciona: 'split' (cada um com a sua renda) ou 'single_income' (uma renda só) */
  householdMode: 'household_mode',
  /** Quem tem a renda no modo de uma renda só: 'me' ou 'partner' */
  householdEarner: 'household_earner',
  /** Última mudança do modo da casa (ms): decide qual aparelho vale */
  householdUpdatedAt: 'household_updated_at',
  /** Conta que paga os gastos da casa lançados pela outra pessoa (não vai para o outro aparelho) */
  householdAccountId: 'household_account_id',
  /** Minha chave Pix, para receber o acerto do casal */
  pixKey: 'pix_key',
  /** Chave Pix da outra pessoa, recebida na sincronização ou digitada (só do aparelho) */
  partnerPixKey: 'couple_partner_pix_key',
  /** Versão do último pacote do casal recebido (só do aparelho) */
  partnerPayloadVersion: 'couple_partner_payload_version',
} as const;

export const AppSettingsRepository = {
  async get(db: SQLiteDatabase, key: string): Promise<string | null> {
    const row = await db.getFirstAsync<{ value: string }>(
      'SELECT value FROM app_settings WHERE key = ?',
      [key]
    );
    return row ? row.value : null;
  },

  async set(db: SQLiteDatabase, key: string, value: string): Promise<void> {
    await db.runAsync(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value]
    );
  },

  async getBool(
    db: SQLiteDatabase,
    key: string,
    defaultValue = false
  ): Promise<boolean> {
    const val = await this.get(db, key);
    if (val === null) return defaultValue;
    return val === 'true' || val === '1';
  },

  async setBool(
    db: SQLiteDatabase,
    key: string,
    value: boolean
  ): Promise<void> {
    await this.set(db, key, value ? 'true' : 'false');
  },

  async delete(db: SQLiteDatabase, key: string): Promise<void> {
    await db.runAsync('DELETE FROM app_settings WHERE key = ?', [key]);
  },
};
