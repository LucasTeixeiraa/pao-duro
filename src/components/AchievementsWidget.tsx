import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, withAlpha } from '../theme/colors';
import { UserAchievement } from '../types';

interface AchievementsWidgetProps {
  achievements: UserAchievement[];
  streakDays: number;
}

export const AchievementsWidget: React.FC<AchievementsWidgetProps> = ({
  achievements,
  streakDays,
}) => {
  const router = useRouter();

  const unlockedCount = achievements.filter((a) => !!a.unlockedAt).length;
  const nextAchievement = achievements.find((a) => !a.unlockedAt);

  return (
    <View style={styles.card}>
      {/* Banner de Streak */}
      <View style={styles.streakBanner}>
        <View style={styles.streakLeft}>
          <View style={styles.flameCircle}>
            <Ionicons name="flame" size={20} color={colors.accentOrange} />
          </View>
          <View>
            <Text style={styles.streakTitle}>
              {streakDays > 0
                ? `${streakDays} dias seguidos`
                : 'Inicie seu Streak hoje!'}
            </Text>
            <Text style={styles.streakSubtitle}>
              {streakDays > 0
                ? 'Mantendo lançamentos e controle em dia 🔥'
                : 'Lance gastos para ativar seu streak'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={() => router.push('/achievements')}
          style={styles.badgeCounter}
          activeOpacity={0.7}
        >
          <Ionicons name="trophy" size={14} color={colors.accentYellow} />
          <Text style={styles.badgeCounterText}>
            {unlockedCount}/{achievements.length}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Próxima Conquista a Desbloquear */}
      {nextAchievement && (
        <TouchableOpacity
          style={styles.nextBox}
          onPress={() => router.push('/achievements')}
          activeOpacity={0.8}
        >
          <View style={styles.nextLeft}>
            <View style={styles.nextIconBox}>
              <Ionicons
                name={
                  nextAchievement.icon && nextAchievement.icon in Ionicons.glyphMap
                    ? (nextAchievement.icon as keyof typeof Ionicons.glyphMap)
                    : 'sparkles'
                }
                size={16}
                color={colors.primaryLight}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.nextTitle} numberOfLines={1}>
                Próxima Conquista: {nextAchievement.title}
              </Text>
              <Text style={styles.nextDesc} numberOfLines={1}>
                {nextAchievement.description}
              </Text>
            </View>
          </View>

          <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 12,
  },
  streakBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  streakLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  flameCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: withAlpha(colors.accentOrange, 0.15),
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  streakSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
  },
  badgeCounter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: withAlpha(colors.warning, 0.12),
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
  },
  badgeCounterText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.accentYellow,
  },
  nextBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  nextLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 6,
  },
  nextIconBox: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: withAlpha(colors.primary, 0.15),
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  nextDesc: {
    fontSize: 10,
    color: colors.textMuted,
  },
});
