import { SQLiteDatabase } from 'expo-sqlite';
import { addColumnIfNotExists, NOTIFICATION_INBOX_INDEXES_SQL, NOTIFICATION_INBOX_TABLE_SQL } from '../schema';

/**
 * v18: captura de notificações (PR #5A).
 * - `notification_inbox`: fila de notificações interpretadas, aguardando aprovação.
 *   Estado só do aparelho: fora do backup e do sync do casal, limpa na restauração.
 * - `accounts.institution`/`modality` e `credit_cards.institution`: vínculo
 *   automático da notificação com a conta ou o cartão (vão no backup).
 * Idempotente: o schema base já cria tudo em bancos novos.
 */
export const version = 18;

export async function up(db: SQLiteDatabase): Promise<void> {
  await addColumnIfNotExists(db, 'accounts', 'institution', 'TEXT');
  await addColumnIfNotExists(db, 'accounts', 'modality', 'TEXT');
  await addColumnIfNotExists(db, 'credit_cards', 'institution', 'TEXT');
  await db.execAsync(NOTIFICATION_INBOX_TABLE_SQL);
  await db.execAsync(NOTIFICATION_INBOX_INDEXES_SQL);
}
