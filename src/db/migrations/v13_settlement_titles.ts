import { SQLiteDatabase } from 'expo-sqlite';
import { formatMonthShortBR } from '../../utils/formatters';

/**
 * v13 — Acertos do casal antigos têm o mês cru no título ("Acerto do casal (2026-11)")
 * e na descrição ("… do mês 2026-11"). Passa para o padrão dos novos: "Nov/2026".
 * Idempotente (só mexe em títulos que ainda têm "AAAA-MM").
 */
export const version = 13;

const LEGACY_TITLE = /^Acerto do casal \((\d{4}-\d{2})\)/;

/** Também roda após restaurar backups antigos. */
export async function normalizeSettlementTitles(db: SQLiteDatabase): Promise<void> {
  const rows = await db.getAllAsync<{ id: string; title: string; description: string | null }>(
    "SELECT id, title, description FROM transactions WHERE title LIKE 'Acerto do casal (____-__)%'"
  );
  for (const row of rows) {
    const match = LEGACY_TITLE.exec(row.title);
    if (!match) continue;
    const monthKey = match[1];
    const label = formatMonthShortBR(monthKey);
    const title = row.title.replace(`(${monthKey})`, `(${label})`);
    const description = row.description
      ? row.description.replace(`do mês ${monthKey}`, `de ${label}`)
      : row.description;
    await db.runAsync('UPDATE transactions SET title = ?, description = ? WHERE id = ?', [
      title,
      description,
      row.id,
    ]);
  }
}

export async function up(db: SQLiteDatabase): Promise<void> {
  await normalizeSettlementTitles(db);
}
