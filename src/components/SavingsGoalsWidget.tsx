import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, withAlpha } from '../theme/colors';
import { SavingsGoal } from '../types';
import { MoneyText } from './ui';

interface SavingsGoalsWidgetProps {
  goals: SavingsGoal[];
  isPrivacyMode?: boolean;
}

export const SavingsGoalsWidget: React.FC<SavingsGoalsWidgetProps> = ({
  goals,
  isPrivacyMode = false,
}) => {
  const router = useRouter();

  if (!goals || goals.length === 0) {
    return (
      <View style={styles.card}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Ionicons name="flag-outline" size={18} color={colors.income} />
            <Text style={styles.title}>Metas de Economia</Text>
          </View>
        </View>

        <View style={styles.emptyBox}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="trophy-outline" size={22} color={colors.income} />
          </View>
          <Text style={styles.emptyTitle}>Nenhuma meta cadastrada</Text>
          <Text style={styles.emptySubtitle}>
            Crie uma meta para acompanhar sua reserva de emergência, viagens ou objetivos pessoais.
          </Text>
          <TouchableOpacity
            style={styles.emptyCtaBtn}
            onPress={() => router.push('/(tabs)/goals')}
            activeOpacity={0.8}
          >
            <Ionicons name="add-circle-outline" size={16} color={colors.onAccent} />
            <Text style={styles.emptyCtaText}>Criar Primeira Meta</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Pega as duas principais metas em andamento
  const activeGoals = goals
    .filter((g) => !g.isCompleted)
    .slice(0, 2);

  const displayGoals = activeGoals.length > 0 ? activeGoals : goals.slice(0, 2);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="flag-outline" size={18} color={colors.income} />
          <Text style={styles.title}>Metas em Andamento</Text>
        </View>

        <TouchableOpacity
          onPress={() => router.push('/(tabs)/goals')}
          style={styles.seeAllBtn}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={styles.seeAllText}>Ver todas</Text>
          <Ionicons name="chevron-forward" size={13} color={colors.primaryLight} />
        </TouchableOpacity>
      </View>

      <View style={styles.goalsList}>
        {displayGoals.map((goal) => {
          const progressPercent = Math.min(
            goal.targetAmount > 0
              ? Math.round((goal.currentAmount / goal.targetAmount) * 100)
              : 0,
            100
          );
          const goalColor = goal.color || colors.income;

          return (
            <TouchableOpacity
              key={goal.id}
              style={styles.goalItem}
              onPress={() => router.push('/(tabs)/goals')}
              activeOpacity={0.8}
            >
              <View style={styles.goalTop}>
                <View style={styles.goalLeft}>
                  <View style={[styles.iconCircle, { backgroundColor: withAlpha(goalColor, 0.13) }]}>
                    <Ionicons
                      name={
                        goal.icon && goal.icon in Ionicons.glyphMap
                          ? (goal.icon as keyof typeof Ionicons.glyphMap)
                          : 'shield-checkmark'
                      }
                      size={16}
                      color={goalColor}
                    />
                  </View>
                  <Text style={styles.goalName} numberOfLines={1}>
                    {goal.name}
                  </Text>
                </View>

                <Text style={styles.goalValues}>
                  <MoneyText value={goal.currentAmount} privacy={isPrivacyMode} /> /{' '}
                  <MoneyText value={goal.targetAmount} privacy={isPrivacyMode} style={styles.goalTarget} />
                </Text>
              </View>

              {/* Barra de Progresso */}
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${progressPercent}%`,
                      backgroundColor: goalColor,
                    },
                  ]}
                />
              </View>

              <View style={styles.goalBottom}>
                <Text style={[styles.percentText, { color: goalColor }]}>
                  {progressPercent}% atingido
                </Text>
                {goal.isCompleted && (
                  <Text style={styles.completedBadge}>Meta Concluída! 🎉</Text>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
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
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  seeAllText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primaryLight,
  },
  goalsList: {
    gap: 12,
  },
  goalItem: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 8,
  },
  goalTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  goalLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 8,
  },
  iconCircle: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalName: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    flex: 1,
  },
  goalValues: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.income,
  },
  goalTarget: {
    color: colors.textMuted,
    fontWeight: '400',
    fontSize: 11,
  },
  track: {
    height: 6,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
  goalBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  percentText: {
    fontSize: 11,
    fontWeight: '600',
  },
  completedBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.income,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 10,
    gap: 8,
  },
  emptyIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: withAlpha(colors.primary, 0.14),
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 17,
    paddingHorizontal: 8,
  },
  emptyCtaBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.income,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  emptyCtaText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.onAccent,
  },
});
