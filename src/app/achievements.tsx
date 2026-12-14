import React from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../components/ScreenContainer';
import { useFinancial } from '../context/FinancialContext';
import { colors, withAlpha } from '../theme/colors';

export default function AchievementsScreen() {
  const router = useRouter();
  const { achievements, activeStreakDays } = useFinancial();

  const unlockedCount = achievements.filter((a) => !!a.unlockedAt).length;
  const progressPercent =
    achievements.length > 0
      ? Math.round((unlockedCount / achievements.length) * 100)
      : 0;

  return (
    <ScreenContainer>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Conquistas & Streaks</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Card de Nível do Poupador */}
      <View style={styles.heroCard}>
        <View style={styles.trophyCircle}>
          <Ionicons name="trophy" size={32} color={colors.accentYellow} />
        </View>

        <Text style={styles.heroTitle}>
          {unlockedCount >= 5
            ? 'Mestre das Finanças 🏆'
            : unlockedCount >= 3
            ? 'Poupador Avançado 🌟'
            : 'Iniciante Focado 🌱'}
        </Text>
        <Text style={styles.heroSubtitle}>
          Você desbloqueou {unlockedCount} de {achievements.length} conquistas (
          {progressPercent}% concluído)
        </Text>

        {/* Barra de Progresso Geral */}
        <View style={styles.track}>
          <View
            style={[
              styles.fill,
              {
                width: `${progressPercent}%`,
                backgroundColor: colors.accentYellow,
              },
            ]}
          />
        </View>

        {/* Streak Indicator */}
        <View style={styles.streakRow}>
          <Ionicons name="flame" size={18} color={colors.accentOrange} />
          <Text style={styles.streakText}>
            Streak Atual: <Text style={styles.streakBold}>{activeStreakDays} dias consecutivos</Text>
          </Text>
        </View>
      </View>

      {/* Lista de Conquistas */}
      <Text style={styles.sectionTitle}>Todas as Conquistas</Text>

      <FlatList
        data={achievements}
        keyExtractor={(item) => item.id}
        scrollEnabled={false}
        renderItem={({ item }) => {
          const isUnlocked = !!item.unlockedAt;

          return (
            <View
              style={[
                styles.badgeCard,
                isUnlocked && styles.badgeCardUnlocked,
              ]}
            >
              <View
                style={[
                  styles.badgeIconBox,
                  {
                    backgroundColor: isUnlocked
                      ? withAlpha(colors.warning, 0.15)
                      : colors.surfaceSubtle,
                  },
                ]}
              >
                <Ionicons
                  name={
                    item.icon && item.icon in Ionicons.glyphMap
                      ? (item.icon as keyof typeof Ionicons.glyphMap)
                      : 'sparkles'
                  }
                  size={24}
                  color={isUnlocked ? colors.accentYellow : colors.textMuted}
                />
              </View>

              <View style={styles.badgeInfo}>
                <View style={styles.badgeTop}>
                  <Text
                    style={[
                      styles.badgeTitle,
                      isUnlocked && styles.badgeTitleUnlocked,
                    ]}
                  >
                    {item.title}
                  </Text>
                  {isUnlocked && (
                    <View style={styles.unlockedPill}>
                      <Ionicons
                        name="checkmark-circle"
                        size={12}
                        color={colors.income}
                      />
                      <Text style={styles.unlockedPillText}>Conquistado</Text>
                    </View>
                  )}
                </View>

                <Text style={styles.badgeDesc}>{item.description}</Text>

                {!isUnlocked && (
                  <View style={styles.badgeLockRow}>
                    <Ionicons name="lock-closed" size={11} color={colors.textMuted} />
                    <Text style={styles.badgeLockText}>Ainda bloqueado</Text>
                  </View>
                )}
              </View>
            </View>
          );
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingTop: 8,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 24,
  },
  trophyCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: withAlpha(colors.warning, 0.15),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  heroSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 14,
  },
  track: {
    width: '100%',
    height: 8,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 14,
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: withAlpha(colors.accentOrange, 0.1),
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  streakText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  streakBold: {
    color: colors.accentOrange,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 12,
  },
  badgeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
    opacity: 0.65,
  },
  badgeCardUnlocked: {
    opacity: 1,
    borderColor: withAlpha(colors.warning, 0.3),
    backgroundColor: colors.surfaceElevated,
  },
  badgeIconBox: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  badgeInfo: {
    flex: 1,
  },
  badgeTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  badgeTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textMuted,
  },
  badgeTitleUnlocked: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  unlockedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: withAlpha(colors.primary, 0.15),
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  unlockedPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.income,
  },
  badgeDesc: {
    fontSize: 11,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  badgeLockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  badgeLockText: {
    fontSize: 10,
    color: colors.textMuted,
  },
});
