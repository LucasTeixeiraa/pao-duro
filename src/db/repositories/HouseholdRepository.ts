import { SQLiteDatabase } from 'expo-sqlite';
import { DEFAULT_HOUSEHOLD, Household, HouseholdEarner, HouseholdMode } from '../../domain/household';
import { roundTo2Decimals } from '../../utils/currencyMath';
import { isCoupleLinked } from '../coupleLink';
import { AppSettingsRepository, SETTING_KEYS } from './AppSettingsRepository';

type DeviceRole = 'userA' | 'userB';

/** Modo da casa no arquivo cifrado do casal: quem tem a renda vai pelo papel do aparelho. */
export interface HouseholdSyncItem {
  mode: HouseholdMode;
  earnerRole: DeviceRole;
  updatedAt: number;
}

/** Primeira versão do pacote do casal que entende gasto da casa e orçamento. */
const HOUSEHOLD_PAYLOAD_VERSION = 5;

/** Gastos da casa que a outra pessoa lançou e que ainda não saíram de nenhuma conta daqui. */
const UNLINKED_HOUSE_SPENDING = `is_shared = 1 AND paid_by = 'partner' AND house_funding = 'house'
  AND account_id IS NULL AND classification IN ('despesa_fixa', 'despesa_variavel')`;

const otherRole = (role: DeviceRole): DeviceRole => (role === 'userA' ? 'userB' : 'userA');

export const HouseholdRepository = {
  /** Escolha gravada, mesmo sem pareamento (a tela mostra o que vai valer ao parear). */
  async getSaved(db: SQLiteDatabase): Promise<Household> {
    const rows = await db.getAllAsync<{ key: string; value: string }>(
      `SELECT key, value FROM app_settings WHERE key IN (?, ?, ?, ?)`,
      [
        SETTING_KEYS.householdMode,
        SETTING_KEYS.householdEarner,
        SETTING_KEYS.householdUpdatedAt,
        SETTING_KEYS.householdAccountId,
      ]
    );
    const saved = new Map(rows.map((r) => [r.key, r.value]));
    const accountId = saved.get(SETTING_KEYS.householdAccountId);
    const account = accountId
      ? await db.getFirstAsync<{ id: string }>('SELECT id FROM accounts WHERE id = ? AND is_active = 1', [accountId])
      : null;
    return {
      mode: saved.get(SETTING_KEYS.householdMode) === 'single_income' ? 'single_income' : 'split',
      earner: saved.get(SETTING_KEYS.householdEarner) === 'partner' ? 'partner' : 'me',
      accountId: account?.id ?? null,
      updatedAt: Number(saved.get(SETTING_KEYS.householdUpdatedAt)) || 0,
    };
  },

  /** O que vale agora: sem dois aparelhos pareados não existe gasto da casa. */
  async get(db: SQLiteDatabase): Promise<Household> {
    return (await isCoupleLinked(db)) ? this.getSaved(db) : DEFAULT_HOUSEHOLD;
  },

  async setMode(db: SQLiteDatabase, mode: HouseholdMode, earner: HouseholdEarner): Promise<void> {
    const { updatedAt } = await this.getSaved(db);
    await db.withTransactionAsync(async () => {
      await AppSettingsRepository.set(db, SETTING_KEYS.householdMode, mode);
      await AppSettingsRepository.set(db, SETTING_KEYS.householdEarner, earner);
      // Sempre depois da última mudança conhecida, mesmo com o relógio atrasado
      await AppSettingsRepository.set(db, SETTING_KEYS.householdUpdatedAt, String(Math.max(Date.now(), updatedAt + 1)));
    });
  },

  /** Quanto a outra pessoa já gastou com a conta da casa e ainda não saiu de uma conta daqui. */
  async getPendingHouseSpending(db: SQLiteDatabase): Promise<{ count: number; total: number }> {
    const row = await db.getFirstAsync<{ count: number; total: number }>(
      `SELECT count(*) AS count, COALESCE(SUM(amount), 0) AS total FROM transactions WHERE ${UNLINKED_HOUSE_SPENDING}`
    );
    return { count: row?.count ?? 0, total: roundTo2Decimals(row?.total ?? 0) };
  },

  /**
   * Conta deste aparelho que paga os gastos da casa lançados pela outra pessoa. Vale para
   * os próximos; com `linkPending`, os que já tinham chegado sem conta saem dela agora.
   */
  async setHouseAccount(
    db: SQLiteDatabase,
    accountId: string,
    options: { linkPending?: boolean } = {}
  ): Promise<void> {
    await db.withTransactionAsync(async () => {
      const account = await db.getFirstAsync<{ id: string }>(
        'SELECT id FROM accounts WHERE id = ? AND is_active = 1',
        [accountId]
      );
      if (!account) throw new Error('Escolha uma conta ativa.');
      await AppSettingsRepository.set(db, SETTING_KEYS.householdAccountId, accountId);
      if (!options.linkPending) return;
      const { total } = await this.getPendingHouseSpending(db);
      if (total <= 0) return;
      await db.runAsync('UPDATE accounts SET balance = ROUND(balance - ?, 2) WHERE id = ?', [total, accountId]);
      await db.runAsync(`UPDATE transactions SET account_id = ? WHERE ${UNLINKED_HOUSE_SPENDING}`, [accountId]);
    });
  },

  /** undefined = o modo nunca foi escolhido aqui: não há o que enviar. */
  async toSyncItem(db: SQLiteDatabase, role: DeviceRole): Promise<HouseholdSyncItem | undefined> {
    const { mode, earner, updatedAt } = await this.getSaved(db);
    if (!updatedAt) return undefined;
    return { mode, earnerRole: earner === 'me' ? role : otherRole(role), updatedAt };
  },

  /** Última escolha vence. Chamar dentro de transação. */
  async mergeFromPartnerWithinTransaction(
    db: SQLiteDatabase,
    item: HouseholdSyncItem | undefined,
    senderRole: DeviceRole
  ): Promise<boolean> {
    if (!item || (item.mode !== 'split' && item.mode !== 'single_income')) return false;
    if (!(item.updatedAt > (await this.getSaved(db)).updatedAt)) return false;
    await AppSettingsRepository.set(db, SETTING_KEYS.householdMode, item.mode);
    await AppSettingsRepository.set(db, SETTING_KEYS.householdEarner, item.earnerRole === senderRole ? 'partner' : 'me');
    await AppSettingsRepository.set(db, SETTING_KEYS.householdUpdatedAt, String(item.updatedAt));
    return true;
  },

  async setPartnerPayloadVersion(db: SQLiteDatabase, version: number): Promise<void> {
    await AppSettingsRepository.set(db, SETTING_KEYS.partnerPayloadVersion, String(version));
  },

  /** O último pacote da outra pessoa veio de um app que não conhece gasto da casa. */
  async partnerNeedsUpdate(db: SQLiteDatabase): Promise<boolean> {
    const version = await AppSettingsRepository.get(db, SETTING_KEYS.partnerPayloadVersion);
    return version !== null && Number(version) < HOUSEHOLD_PAYLOAD_VERSION;
  },
};
