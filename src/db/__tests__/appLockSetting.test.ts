/**
 * Bloqueio com digital: preferência só do aparelho. Restaurar num celular sem
 * digital nem PIN não pode trancar o usuário fora do app.
 */
import { exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup, BackupPayloadData } from '../backupRestore';
import { AppSettingsRepository, SETTING_KEYS } from '../repositories/AppSettingsRepository';
import { createBootstrappedDatabase } from './support/sqliteSimulator';

const KEY = SETTING_KEYS.appLockEnabled;

describe('bloqueio com digital', () => {
  it('fica só no aparelho: o backup não leva e restaurar não liga a trava em outro celular', async () => {
    const source = await createBootstrappedDatabase();
    await AppSettingsRepository.setBool(source, KEY, true);
    const json = await exportDatabaseToBackupJSON(source);
    expect(json).not.toMatch(/app_lock_enabled/);

    const target = await createBootstrappedDatabase();
    const backup = JSON.parse(json) as BackupPayloadData;
    backup.appSettings = [...(backup.appSettings ?? []), { key: KEY, value: 'true' }];
    await target.withTransactionAsync(() => replaceDatabaseDataFromBackup(target, backup));

    expect(await AppSettingsRepository.getBool(target, KEY, false)).toBe(false);
  });
});
