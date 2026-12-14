import { SQLiteDatabase } from 'expo-sqlite';
import { UserAchievement } from '../../types';

interface AchievementRow {
  id: string;
  badge_key: string;
  title: string;
  description: string;
  icon: string;
  category: 'streak' | 'savings' | 'organization';
  progress: number;
  target: number;
  unlocked_at: number | null;
  created_at: number;
}

export const AchievementRepository = {
  async getAll(db: SQLiteDatabase): Promise<UserAchievement[]> {
    const rows = await db.getAllAsync<AchievementRow>(
      'SELECT * FROM user_achievements ORDER BY unlocked_at DESC, progress DESC, created_at ASC'
    );

    return rows.map((r) => ({
      id: r.id,
      badgeKey: r.badge_key,
      title: r.title,
      description: r.description,
      icon: r.icon,
      category: r.category,
      progress: r.progress,
      target: r.target,
      unlockedAt: r.unlocked_at ?? undefined,
      createdAt: r.created_at,
    }));
  },

  async unlock(
    db: SQLiteDatabase,
    badgeKey: string
  ): Promise<UserAchievement | null> {
    const row = await db.getFirstAsync<AchievementRow>(
      'SELECT * FROM user_achievements WHERE badge_key = ?',
      [badgeKey]
    );

    if (!row) return null;
    if (row.unlocked_at !== null) return null; // já desbloqueado anteriormente

    const now = Date.now();
    await db.runAsync(
      'UPDATE user_achievements SET unlocked_at = ?, progress = target WHERE badge_key = ?',
      [now, badgeKey]
    );

    return {
      id: row.id,
      badgeKey: row.badge_key,
      title: row.title,
      description: row.description,
      icon: row.icon,
      category: row.category,
      progress: row.target,
      target: row.target,
      unlockedAt: now,
      createdAt: row.created_at,
    };
  },

  async updateProgress(
    db: SQLiteDatabase,
    badgeKey: string,
    progress: number
  ): Promise<UserAchievement | null> {
    const row = await db.getFirstAsync<AchievementRow>(
      'SELECT * FROM user_achievements WHERE badge_key = ?',
      [badgeKey]
    );

    if (!row) return null;
    if (row.unlocked_at !== null) return null;

    const newProgress = Math.min(progress, row.target);
    const shouldUnlock = newProgress >= row.target;
    const unlockedAt = shouldUnlock ? Date.now() : null;

    await db.runAsync(
      'UPDATE user_achievements SET progress = ?, unlocked_at = ? WHERE badge_key = ?',
      [newProgress, unlockedAt, badgeKey]
    );

    if (shouldUnlock) {
      return {
        id: row.id,
        badgeKey: row.badge_key,
        title: row.title,
        description: row.description,
        icon: row.icon,
        category: row.category,
        progress: row.target,
        target: row.target,
        unlockedAt: unlockedAt ?? undefined,
        createdAt: row.created_at,
      };
    }

    return null;
  },

  /**
   * Avalia todas as métricas do banco em uma única consulta EXISTS otimizada
   * e desbloqueia as conquistas correspondentes.
   */
  async checkAndRefreshAchievements(
    db: SQLiteDatabase
  ): Promise<UserAchievement[]> {
    const newlyUnlocked: UserAchievement[] = [];

    const flags = await db.getFirstAsync<{
      has_tx: number;
      has_goal_deposit: number;
      has_tags: number;
      has_import: number;
    }>(`
      SELECT
        EXISTS(SELECT 1 FROM transactions) AS has_tx,
        EXISTS(SELECT 1 FROM savings_goals WHERE current_amount > 0) AS has_goal_deposit,
        EXISTS(SELECT 1 FROM transaction_tags) AS has_tags,
        EXISTS(SELECT 1 FROM transactions WHERE import_hash IS NOT NULL) AS has_import
    `);

    if (!flags) return newlyUnlocked;

    const checks: [number, string][] = [
      [flags.has_tx, 'first_tx'],
      [flags.has_goal_deposit, 'goal_deposit'],
      [flags.has_tags, 'tag_master'],
      [flags.has_import, 'import_pro'],
    ];

    for (const [condition, badgeKey] of checks) {
      if (condition === 1) {
        const unlocked = await this.unlock(db, badgeKey);
        if (unlocked) newlyUnlocked.push(unlocked);
      }
    }

    return newlyUnlocked;
  },
};
