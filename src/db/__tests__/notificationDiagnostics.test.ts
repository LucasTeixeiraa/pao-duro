/**
 * Gravador de Diagnóstico (PR #5B) no banco real: desligado por padrão, guarda só
 * o texto mascarado, respeita o limite e nunca vai para o backup.
 */
import { exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup, BackupPayloadData } from '../backupRestore';
import { NotificationDiagnosticsRepository } from '../repositories/NotificationDiagnosticsRepository';
import { DIAGNOSTICS_MAX, DiagnosticEntry } from '../../domain/notifications/diagnostics';
import { createBootstrappedDatabase } from './support/sqliteSimulator';

const entry = (at: number): DiagnosticEntry => ({
  at,
  packageName: 'com.nu.production',
  title: 'Compra aprovada',
  text: 'Compra de R$ 11,11 em PADARIA',
  outcome: 'fila',
  institution: 'nubank',
  intent: 'compra',
});

describe('NotificationDiagnosticsRepository', () => {
  it('nasce desligado e vazio; liga, grava e apaga', async () => {
    const db = await createBootstrappedDatabase();
    expect(await NotificationDiagnosticsRepository.isEnabled(db)).toBe(false);
    expect(await NotificationDiagnosticsRepository.list(db)).toEqual([]);

    await NotificationDiagnosticsRepository.setEnabled(db, true);
    await NotificationDiagnosticsRepository.record(db, [entry(1), entry(2)]);
    expect((await NotificationDiagnosticsRepository.list(db)).map((e) => e.at)).toEqual([2, 1]);

    await NotificationDiagnosticsRepository.clear(db);
    expect(await NotificationDiagnosticsRepository.list(db)).toEqual([]);
    expect(await NotificationDiagnosticsRepository.isEnabled(db)).toBe(true);
  });

  it('guarda no máximo DIAGNOSTICS_MAX registros', async () => {
    const db = await createBootstrappedDatabase();
    await NotificationDiagnosticsRepository.record(db, Array.from({ length: DIAGNOSTICS_MAX + 5 }, (_, i) => entry(i)));
    const log = await NotificationDiagnosticsRepository.list(db);
    expect(log).toHaveLength(DIAGNOSTICS_MAX);
    expect(log[0].at).toBe(DIAGNOSTICS_MAX + 4);
  });

  it('log corrompido é tratado como vazio, sem derrubar a captura', async () => {
    const db = await createBootstrappedDatabase();
    db.raw.exec("INSERT INTO app_settings (key, value) VALUES ('notification_diagnostics_log', '{quebrado')");
    expect(await NotificationDiagnosticsRepository.list(db)).toEqual([]);
    await NotificationDiagnosticsRepository.record(db, [entry(7)]);
    expect((await NotificationDiagnosticsRepository.list(db)).map((e) => e.at)).toEqual([7]);
  });

  it('o backup não leva o gravador; restaurar mantém o do aparelho', async () => {
    const source = await createBootstrappedDatabase();
    await NotificationDiagnosticsRepository.setEnabled(source, true);
    await NotificationDiagnosticsRepository.record(source, [entry(1)]);
    const json = await exportDatabaseToBackupJSON(source);
    expect(json).not.toMatch(/notification_diagnostics/);

    const target = await createBootstrappedDatabase();
    await NotificationDiagnosticsRepository.record(target, [entry(9)]);
    const backup = JSON.parse(json) as BackupPayloadData;
    backup.appSettings = [
      ...(backup.appSettings ?? []),
      { key: 'notification_diagnostics_enabled', value: 'true' },
      { key: 'notification_diagnostics_log', value: '[]' },
    ];
    await target.withTransactionAsync(() => replaceDatabaseDataFromBackup(target, backup));

    expect(await NotificationDiagnosticsRepository.isEnabled(target)).toBe(false);
    expect((await NotificationDiagnosticsRepository.list(target)).map((e) => e.at)).toEqual([9]);
  });
});
