/**
 * Registro dos alertas de teto já enviados (PR #8): fica só no aparelho. O
 * backup não o leva e restaurar mantém o do aparelho, para um backup de outro
 * celular não repetir nem calar avisos deste.
 */
import { exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup, BackupPayloadData } from '../backupRestore';
import { AppSettingsRepository, SETTING_KEYS } from '../repositories/AppSettingsRepository';
import { createBootstrappedDatabase } from './support/sqliteSimulator';

const KEY = SETTING_KEYS.budgetAlertsSent;

describe('registro dos alertas de teto', () => {
  it('o backup não leva o registro; restaurar mantém o do aparelho', async () => {
    const source = await createBootstrappedDatabase();
    await AppSettingsRepository.set(source, KEY, '{"month":"2026-12","keys":["a:80"]}');
    const json = await exportDatabaseToBackupJSON(source);
    expect(json).not.toMatch(/budget_alerts_sent/);

    const target = await createBootstrappedDatabase();
    await AppSettingsRepository.set(target, KEY, '{"month":"2026-12","keys":["b:100"]}');
    const backup = JSON.parse(json) as BackupPayloadData;
    backup.appSettings = [...(backup.appSettings ?? []), { key: KEY, value: '{"month":"2026-12","keys":[]}' }];
    await target.withTransactionAsync(() => replaceDatabaseDataFromBackup(target, backup));

    expect(await AppSettingsRepository.get(target, KEY)).toBe('{"month":"2026-12","keys":["b:100"]}');
  });

  it('a preferência do alerta vai no backup, como os outros lembretes', async () => {
    const source = await createBootstrappedDatabase();
    await AppSettingsRepository.setBool(source, SETTING_KEYS.budgetAlertsEnabled, false);
    const json = await exportDatabaseToBackupJSON(source);

    const target = await createBootstrappedDatabase();
    await target.withTransactionAsync(() =>
      replaceDatabaseDataFromBackup(target, JSON.parse(json) as BackupPayloadData)
    );
    expect(await AppSettingsRepository.getBool(target, SETTING_KEYS.budgetAlertsEnabled, true)).toBe(false);
  });
});
