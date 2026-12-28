import type { SQLiteDatabase } from 'expo-sqlite';
import { fromCents, toCents } from '../utils/currencyMath';
import { AccountRepository } from './repositories/AccountRepository';
import { AppSettingsRepository, SETTING_KEYS } from './repositories/AppSettingsRepository';

export interface FirstRunAccount {
  /** Identifica a linha na tela; a conta nova ainda não tem id */
  key: string;
  id?: string;
  name: string;
  used: boolean;
  balanceCents: number;
}

export interface FirstRunSetup {
  accounts: FirstRunAccount[];
  /** Forma de pagamento → `key` da conta de onde ela sai; null = sem conta padrão */
  paymentAccounts: Record<string, string | null>;
}

/** App vazio e primeiro uso ainda não feito nem pulado. Quem atualiza com dados nunca vê. */
export async function needsFirstRun(db: SQLiteDatabase): Promise<boolean> {
  if (await AppSettingsRepository.getBool(db, SETTING_KEYS.firstRunDone, false)) return false;
  return !(await db.getFirstAsync('SELECT 1 FROM transactions LIMIT 1'));
}

/**
 * Grava as escolhas do primeiro uso numa transação só: nomes, contas novas, saldos
 * (como ajuste "Saldo inicial", fora de receitas e despesas) e a conta de cada forma de
 * pagamento. Conta marcada como não usada sai, desde que esteja vazia e sem lançamento.
 */
export async function applyFirstRunSetup(db: SQLiteDatabase, setup: FirstRunSetup): Promise<void> {
  await db.withTransactionAsync(async () => {
    const idByKey = new Map<string, string>();

    for (const item of setup.accounts) {
      const name = item.name.trim();
      if (item.used && !item.id) {
        const created = await AccountRepository.insert(db, {
          name: name || 'Conta',
          type: 'checking',
          balance: 0,
          color: '#06B6D4',
          icon: 'account-balance',
          isFavorite: false,
          isActive: true,
        });
        idByKey.set(item.key, created.id);
      } else if (item.id) {
        const current = await AccountRepository.getById(db, item.id);
        if (!current) continue;
        if (!item.used) {
          const inUse = await db.getFirstAsync(
            'SELECT 1 FROM transactions WHERE account_id = ? OR destination_account_id = ? LIMIT 1',
            [item.id, item.id]
          );
          if (!inUse && toCents(current.balance) === 0) {
            await AccountRepository.deleteWithinTransaction(db, item.id);
            continue;
          }
        } else if (name && name !== current.name) {
          await AccountRepository.update(db, { ...current, name });
        }
        idByKey.set(item.key, item.id);
      }
      const id = idByKey.get(item.key);
      if (item.used && id && item.balanceCents !== 0) {
        await AccountRepository.adjustBalanceWithinTransaction(db, id, fromCents(item.balanceCents), {
          title: 'Saldo inicial',
          notes: 'Informado no primeiro uso',
          createAdjustmentTx: true,
        });
      }
    }

    for (const [methodId, key] of Object.entries(setup.paymentAccounts)) {
      if (key !== null && !setup.accounts.some((a) => a.key === key)) {
        throw new Error('Conta da forma de pagamento não encontrada.');
      }
      await db.runAsync('UPDATE payment_methods SET account_id = ? WHERE id = ?', [
        key === null ? null : (idByKey.get(key) ?? null),
        methodId,
      ]);
    }

    // A conta preferida pode ter saído: a primeira que ficou assume
    if (setup.accounts.length > 0 && !(await db.getFirstAsync('SELECT 1 FROM accounts WHERE is_favorite = 1 LIMIT 1'))) {
      await db.runAsync(
        'UPDATE accounts SET is_favorite = 1 WHERE id = (SELECT id FROM accounts WHERE is_active = 1 ORDER BY display_order LIMIT 1)'
      );
    }
    await AppSettingsRepository.setBool(db, SETTING_KEYS.firstRunDone, true);
  });
}
