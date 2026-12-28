import { SQLiteDatabase } from 'expo-sqlite';
import { Account, AccountType } from '../../types';
import { ADJUSTMENT_CATEGORY_ID, ensureAdjustmentCategory } from '../schema';

interface AccountRow {
  id: string;
  name: string;
  type: string;
  balance: number;
  color: string;
  icon: string;
  is_favorite: number;
  is_active: number;
  display_order: number;
  created_at: number;
  institution?: string | null;
  modality?: string | null;
}

const mapRowToAccount = (r: AccountRow): Account => ({
  id: r.id,
  name: r.name,
  type: r.type as AccountType,
  balance: Math.round(Number(r.balance || 0) * 100) / 100,
  color: r.color,
  icon: r.icon,
  isFavorite: r.is_favorite === 1,
  isActive: r.is_active === 1,
  order: r.display_order,
  createdAt: r.created_at,
  institution: (r.institution as Account['institution']) ?? undefined,
  modality: (r.modality as Account['modality']) ?? undefined,
});

export const AccountRepository = {
  async getAll(db: SQLiteDatabase): Promise<Account[]> {
    const rows = await db.getAllAsync<AccountRow>(
      `SELECT id, name, type, balance, color, icon, is_favorite, is_active, display_order, created_at
       FROM accounts
       ORDER BY is_active DESC, display_order ASC, name ASC`
    );
    return rows.map(mapRowToAccount);
  },

  async getActive(db: SQLiteDatabase): Promise<Account[]> {
    const rows = await db.getAllAsync<AccountRow>(
      `SELECT id, name, type, balance, color, icon, is_favorite, is_active, display_order, created_at
       FROM accounts
       WHERE is_active = 1
       ORDER BY display_order ASC, name ASC`
    );
    return rows.map(mapRowToAccount);
  },

  async getById(db: SQLiteDatabase, id: string): Promise<Account | null> {
    const row = await db.getFirstAsync<AccountRow>(
      `SELECT id, name, type, balance, color, icon, is_favorite, is_active, display_order, created_at
       FROM accounts
       WHERE id = ?`,
      [id]
    );
    return row ? mapRowToAccount(row) : null;
  },

  async insert(
    db: SQLiteDatabase,
    account: Omit<Account, 'id' | 'createdAt' | 'order'> & {
      id?: string;
      order?: number;
      createdAt?: number;
    }
  ): Promise<Account> {
    const id =
      account.id || `acc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const createdAt = account.createdAt || Date.now();

    let order = account.order;
    if (order === undefined) {
      const maxRow = await db.getFirstAsync<{ max_order: number | null }>(
        'SELECT MAX(display_order) as max_order FROM accounts'
      );
      order =
        maxRow?.max_order !== null && maxRow?.max_order !== undefined
          ? maxRow.max_order + 1
          : 0;
    }

    const roundedBalance =
      Math.round(Number(account.balance || 0) * 100) / 100;

    const newAccount: Account = {
      id,
      name: account.name,
      type: account.type,
      balance: roundedBalance,
      color: account.color || '#8B5CF6',
      icon: account.icon || 'account-balance',
      isFavorite: account.isFavorite ?? false,
      isActive: account.isActive ?? true,
      order,
      createdAt,
    };

    await db.runAsync(
      `INSERT INTO accounts (id, name, type, balance, color, icon, is_favorite, is_active, display_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newAccount.id,
        newAccount.name,
        newAccount.type,
        newAccount.balance,
        newAccount.color,
        newAccount.icon,
        newAccount.isFavorite ? 1 : 0,
        newAccount.isActive ? 1 : 0,
        newAccount.order,
        newAccount.createdAt,
      ]
    );

    return newAccount;
  },

  /**
   * Edita os dados cadastrais da conta. O saldo NÃO é regravado aqui: ele só muda
   * por lançamentos, transferências ou `adjustBalance` (senão um objeto desatualizado
   * da tela poderia desfazer movimentações).
   */
  async update(db: SQLiteDatabase, account: Account): Promise<void> {
    await db.runAsync(
      `UPDATE accounts
       SET name = ?, type = ?, color = ?, icon = ?, is_favorite = ?, is_active = ?, display_order = ?
       WHERE id = ?`,
      [
        account.name,
        account.type,
        account.color,
        account.icon,
        account.isFavorite ? 1 : 0,
        account.isActive ? 1 : 0,
        account.order,
        account.id,
      ]
    );
  },

  /** O que perde o vínculo se a conta for excluída (mostrado na confirmação). */
  async countLinks(
    db: SQLiteDatabase,
    id: string
  ): Promise<{ transactions: number; categories: number; paymentMethods: number; cards: number; vaults: number }> {
    const row = await db.getFirstAsync<{
      transactions: number;
      categories: number;
      paymentMethods: number;
      cards: number;
      vaults: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM transactions WHERE account_id = ?1 OR destination_account_id = ?1) AS transactions,
         (SELECT COUNT(*) FROM categories WHERE account_id = ?1) AS categories,
         (SELECT COUNT(*) FROM payment_methods WHERE account_id = ?1) AS paymentMethods,
         (SELECT COUNT(*) FROM credit_cards WHERE account_id = ?1) AS cards,
         (SELECT COUNT(*) FROM savings_goals WHERE account_id = ?1) AS vaults`,
      [id]
    );
    return row ?? { transactions: 0, categories: 0, paymentMethods: 0, cards: 0, vaults: 0 };
  },

  async delete(db: SQLiteDatabase, id: string): Promise<void> {
    await db.withTransactionAsync(() => this.deleteWithinTransaction(db, id));
  },

  /** Exclusão dentro de uma transação já aberta (ex.: primeiro uso). */
  async deleteWithinTransaction(db: SQLiteDatabase, id: string): Promise<void> {
    // Desvincula antes de deletar para respeitar Foreign Keys e preservar histórico
    await db.runAsync(
      'UPDATE transactions SET account_id = NULL WHERE account_id = ?',
      [id]
    );
    await db.runAsync(
      'UPDATE transactions SET destination_account_id = NULL WHERE destination_account_id = ?',
      [id]
    );
    await db.runAsync(
      'UPDATE payment_methods SET account_id = NULL WHERE account_id = ?',
      [id]
    );
    await db.runAsync(
      'UPDATE credit_cards SET account_id = NULL WHERE account_id = ?',
      [id]
    );
    await db.runAsync(
      'UPDATE savings_goals SET account_id = NULL WHERE account_id = ?',
      [id]
    );
    await db.runAsync('UPDATE categories SET account_id = NULL WHERE account_id = ?', [id]);
    await db.runAsync('DELETE FROM accounts WHERE id = ?', [id]);
  },

  async updateBalance(
    db: SQLiteDatabase,
    id: string,
    delta: number
  ): Promise<void> {
    const roundedDelta = Math.round(Number(delta) * 100) / 100;
    await db.runAsync(
      'UPDATE accounts SET balance = ROUND(balance + ?, 2) WHERE id = ?',
      [roundedDelta, id]
    );
  },

  async adjustBalance(
    db: SQLiteDatabase,
    accountId: string,
    newBalance: number,
    notes?: string,
    createAdjustmentTx: boolean = false
  ): Promise<void> {
    await db.withTransactionAsync(() =>
      this.adjustBalanceWithinTransaction(db, accountId, newBalance, { notes, createAdjustmentTx })
    );
  },

  /** Ajuste dentro de uma transação já aberta. */
  async adjustBalanceWithinTransaction(
    db: SQLiteDatabase,
    accountId: string,
    newBalance: number,
    { notes, createAdjustmentTx = false, title }: { notes?: string; createAdjustmentTx?: boolean; title?: string }
  ): Promise<void> {
    const roundedNewBalance =
      Math.round(Number(newBalance) * 100) / 100;

    const current = await this.getById(db, accountId);
    if (!current) {
      throw new Error(`Conta não encontrada: ${accountId}`);
    }

    const diff = Math.round((roundedNewBalance - current.balance) * 100) / 100;

    await db.runAsync('UPDATE accounts SET balance = ? WHERE id = ?', [
      roundedNewBalance,
      accountId,
    ]);

    if (createAdjustmentTx && Math.abs(diff) >= 0.01) {
      // Data e hora locais (toISOString usaria UTC e poderia cair no dia seguinte)
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
      await ensureAdjustmentCategory(db);
      const txId = `tx-adj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      // Ajuste é um tipo próprio: valor com sinal, fora de receitas e despesas.
      // O saldo já foi gravado acima, então o lançamento entra sem aplicar efeito de novo.
      await db.runAsync(
        `INSERT INTO transactions (
          id, title, description, amount, date, classification,
          category_id, category_name, category_icon, category_color,
          account_id, is_fixed, created_at
        ) VALUES (?, ?, ?, ?, ?, 'ajuste_saldo', ?, 'Ajuste de Saldo', 'tune', '#94A3B8', ?, 0, ?)`,
        [
          txId,
          `${title ?? 'Ajuste de Saldo'} - ${current.name}`,
          notes ||
            `Ajuste manual de saldo de R$ ${current.balance.toFixed(2)} para R$ ${roundedNewBalance.toFixed(2)}`,
          diff,
          dateStr,
          ADJUSTMENT_CATEGORY_ID,
          accountId,
          Date.now(),
        ]
      );
    }
  },

  async bulkInsert(db: SQLiteDatabase, accounts: Account[]): Promise<void> {
    if (!accounts || accounts.length === 0) return;

    await db.withTransactionAsync(async () => {
      const stmt = await db.prepareAsync(
        `INSERT OR REPLACE INTO accounts (
          id, name, type, balance, color, icon, is_favorite, is_active, display_order, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      try {
        for (let i = 0; i < accounts.length; i++) {
          const acc = accounts[i];
          const order = acc.order !== undefined ? acc.order : i;
          const roundedBalance =
            Math.round(Number(acc.balance || 0) * 100) / 100;

          await stmt.executeAsync([
            acc.id,
            acc.name,
            acc.type,
            roundedBalance,
            acc.color || '#8B5CF6',
            acc.icon || 'account-balance',
            acc.isFavorite ? 1 : 0,
            acc.isActive ? 1 : 0,
            order,
            acc.createdAt || Date.now(),
          ]);
        }
      } finally {
        await stmt.finalizeAsync();
      }
    });
  },
};
