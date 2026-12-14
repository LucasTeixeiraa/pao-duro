import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { colors } from '../theme/colors';
import { formatMonthYearBR } from '../utils/formatters';

export interface MonthSelectorProps {
  currentMonthKey: string; // "YYYY-MM"
  onMonthChange: (newMonthKey: string) => void;
}

export const MonthSelector: React.FC<MonthSelectorProps> = ({
  currentMonthKey,
  onMonthChange,
}) => {
  const handlePrevMonth = () => {
    void Haptics.selectionAsync();
    const [year, month] = currentMonthKey.split('-').map(Number);
    const date = new Date(year, month - 2, 1);
    const newYear = date.getFullYear();
    const newMonth = String(date.getMonth() + 1).padStart(2, '0');
    onMonthChange(`${newYear}-${newMonth}`);
  };

  const handleNextMonth = () => {
    void Haptics.selectionAsync();
    const [year, month] = currentMonthKey.split('-').map(Number);
    const date = new Date(year, month, 1);
    const newYear = date.getFullYear();
    const newMonth = String(date.getMonth() + 1).padStart(2, '0');
    onMonthChange(`${newYear}-${newMonth}`);
  };

  const panGesture = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-15, 15])
    .onEnd((e) => {
      'worklet';
      if (e.translationX > 40) {
        runOnJS(handlePrevMonth)();
      } else if (e.translationX < -40) {
        runOnJS(handleNextMonth)();
      }
    });

  return (
    <GestureDetector gesture={panGesture}>
      <View style={styles.container}>
        <TouchableOpacity
          style={styles.arrowButton}
          onPress={handlePrevMonth}
          hitSlop={7}
          activeOpacity={0.7}
          accessibilityLabel="Mês anterior"
        >
          <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.centerInfo}>
          <Ionicons name="calendar-outline" size={14} color={colors.primaryLight} />
          <Text style={styles.monthText}>
            {formatMonthYearBR(currentMonthKey)}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.arrowButton}
          onPress={handleNextMonth}
          hitSlop={7}
          activeOpacity={0.7}
          accessibilityLabel="Próximo mês"
        >
          <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
  },
  arrowButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  monthText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
});
