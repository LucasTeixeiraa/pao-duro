import { SQLiteDatabase } from 'expo-sqlite';
import * as v9 from './v9_inactive_categories_and_adjustments';
import * as v10 from './v10_couple_goals';
import * as v11 from './v11_invoice_payment_transactions';
import * as v12 from './v12_lote1_icons_and_indexes';
import * as v13 from './v13_settlement_titles';
import * as v14 from './v14_couple_split_rules';
import * as v15 from './v15_closures';
import * as v16 from './v16_legacy_settlement_net';
import * as v17 from './v17_couple_sync_v4';
import * as v18 from './v18_notification_inbox';
import * as v19 from './v19_transaction_external_id';
import * as v20 from './v20_savings_auto_contribution';
import * as v21 from './v21_savings_provision_fixed';
import * as v22 from './v22_inbox_payment_method';
import * as v23 from './v23_household';
import * as v24 from './v24_spending_events';
import * as v25 from './v25_fixed_expense_skips';

export interface Migration {
  version: number;
  up: (db: SQLiteDatabase) => Promise<void>;
}

/**
 * Migrações incrementais aplicadas DEPOIS do schema base (`../schema.ts`).
 * O schema base é a versão 8; registre aqui apenas versões maiores, em ordem:
 *
 *   import * as v11 from './v11_minha_mudanca';
 *   export const migrations: Migration[] = [..., { version: v11.version, up: v11.up }];
 *
 * Ao adicionar uma coluna/tabela, atualize também `../schema.ts` (bancos novos)
 * e `../backupRestore.ts`.
 */
export const migrations: Migration[] = [
  { version: v9.version, up: v9.up },
  { version: v10.version, up: v10.up },
  { version: v11.version, up: v11.up },
  { version: v12.version, up: v12.up },
  { version: v13.version, up: v13.up },
  { version: v14.version, up: v14.up },
  { version: v15.version, up: v15.up },
  { version: v16.version, up: v16.up },
  { version: v17.version, up: v17.up },
  { version: v18.version, up: v18.up },
  { version: v19.version, up: v19.up },
  { version: v20.version, up: v20.up },
  { version: v21.version, up: v21.up },
  { version: v22.version, up: v22.up },
  { version: v23.version, up: v23.up },
  { version: v24.version, up: v24.up },
  { version: v25.version, up: v25.up },
];

export const getAppliedMigrationVersions = async (
  db: SQLiteDatabase
): Promise<number[]> => {
  const rows = await db.getAllAsync<{ version: number }>(
    'SELECT version FROM migrations ORDER BY version ASC'
  );
  return rows.map((r) => r.version);
};

export const runMigrations = async (
  db: SQLiteDatabase
): Promise<number[]> => {
  const appliedVersions = await getAppliedMigrationVersions(db);
  const newlyApplied: number[] = [];

  for (const migration of migrations) {
    if (!appliedVersions.includes(migration.version)) {
      await db.withTransactionAsync(async () => {
        await migration.up(db);
        await db.runAsync(
          'INSERT OR REPLACE INTO migrations (version, applied_at) VALUES (?, ?)',
          [migration.version, Date.now()]
        );
      });
      newlyApplied.push(migration.version);
    }
  }

  return newlyApplied;
};
