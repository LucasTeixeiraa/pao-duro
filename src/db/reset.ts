import type { SQLiteDatabase } from 'expo-sqlite';
import initialUserBackup from '../data/initialUserBackup.json';
import { BackupPayloadData, replaceDatabaseDataFromBackup } from './backupRestore';

/**
 * "Restaurar padrões": volta o banco ao estado de instalação nova numa única transação.
 * A restauração apaga todas as tabelas de dados (inclusive closures, metas e regras do
 * casal, acertos e tombstones) e termina no seedEssentials, então as categorias técnicas
 * (transferência, ajuste, fatura), tags e contas padrão sempre voltam.
 * O pareamento do casal é do aparelho e não é desfeito. Se algo falhar, nada muda.
 */
export async function resetDatabaseToDefaults(
  db: SQLiteDatabase,
  initialData: BackupPayloadData = initialUserBackup as unknown as BackupPayloadData
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await replaceDatabaseDataFromBackup(db, initialData);
    await db.runAsync(
      "DELETE FROM app_settings WHERE key IN ('seeded_default_cards', 'seeded_default_goals', 'household_account_id', 'first_run_done')"
    );
    await db.runAsync("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('privacy_mode', 'false')");
  });
}
