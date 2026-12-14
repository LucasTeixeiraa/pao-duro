import { SQLiteDatabase } from 'expo-sqlite';

/**
 * Estado da conta compartilhada do casal (dois apps pareados lançando em conjunto).
 * É a fonte única para a regra "rateio só existe com conta compartilhada":
 * os repositórios consultam aqui antes de gravar um lançamento rateado.
 *
 * As chaves são gravadas por CoupleSyncService.setPairingInfo / unpair.
 */
const PAIRING_KEYS = ['couple_secret_key', 'couple_device_role', 'couple_sync_folder_id'];

export async function isCoupleLinked(db: SQLiteDatabase): Promise<boolean> {
  const rows = await db.getAllAsync<{ key: string }>(
    `SELECT key FROM app_settings
     WHERE key IN ('couple_secret_key', 'couple_device_role', 'couple_sync_folder_id')
       AND value IS NOT NULL AND value != ''`
  );
  return rows.length === PAIRING_KEYS.length;
}

/** Nome do(a) parceiro(a) informado no pareamento, ou um rótulo neutro. */
export async function getPartnerName(db: SQLiteDatabase): Promise<string> {
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_settings WHERE key = 'couple_partner_name'"
  );
  return row?.value?.trim() || 'parceiro(a)';
}
