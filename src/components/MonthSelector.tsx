import React from 'react';
import { StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { colors } from '../theme/colors';
import { layout, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { formatMonthYearBR } from '../utils/formatters';

/** Avança ou volta `dir` meses a partir de "AAAA-MM". */
export function shiftMonthKey(monthKey: string, dir: -1 | 1): string {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1 + dir, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export interface PeriodStepperProps {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  /** Toque no rótulo (ex.: abrir o seletor de período). Mostra a seta ▾ */
  onPressLabel?: () => void;
  prevLabel?: string;
  nextLabel?: string;
  labelAccessibility?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Seletor de período único do app: setas nas pontas, rótulo no meio e
 * arrastar para os lados troca o período. Usado no Início, Extrato,
 * Planejar e Calendário.
 */
export const PeriodStepper: React.FC<PeriodStepperProps> = ({
  label,
  onPrev,
  onNext,
  onPressLabel,
  prevLabel = 'Mês anterior',
  nextLabel = 'Próximo mês',
  labelAccessibility,
  style,
}) => {
  const prev = () => {
    void Haptics.selectionAsync();
    onPrev();
  };
  const next = () => {
    void Haptics.selectionAsync();
    onNext();
  };

  const panGesture = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-15, 15])
    .onEnd((e) => {
      'worklet';
      if (e.translationX > 40) runOnJS(prev)();
      else if (e.translationX < -40) runOnJS(next)();
    });

  const center = (
    <>
      <Ionicons name="calendar-outline" size={layout.iconSm} color={colors.primaryLight} />
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      {onPressLabel ? (
        <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
      ) : null}
    </>
  );

  return (
    <GestureDetector gesture={panGesture}>
      <View style={[styles.container, style]}>
        <TouchableOpacity
          style={styles.arrow}
          onPress={prev}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={prevLabel}
        >
          <Ionicons name="chevron-back" size={layout.iconMd} color={colors.textPrimary} />
        </TouchableOpacity>

        {onPressLabel ? (
          <TouchableOpacity
            style={styles.center}
            onPress={onPressLabel}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={labelAccessibility ?? `Período: ${label}. Toque para escolher`}
          >
            {center}
          </TouchableOpacity>
        ) : (
          <View style={styles.center} accessible accessibilityLabel={labelAccessibility ?? label}>
            {center}
          </View>
        )}

        <TouchableOpacity
          style={styles.arrow}
          onPress={next}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={nextLabel}
        >
          <Ionicons name="chevron-forward" size={layout.iconMd} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>
    </GestureDetector>
  );
};

export interface MonthSelectorProps {
  currentMonthKey: string; // "AAAA-MM"
  onMonthChange: (newMonthKey: string) => void;
  style?: StyleProp<ViewStyle>;
}

/** Seletor de mês simples (sem recortes de período), no visual único do app. */
export const MonthSelector: React.FC<MonthSelectorProps> = ({
  currentMonthKey,
  onMonthChange,
  style,
}) => (
  <PeriodStepper
    label={formatMonthYearBR(currentMonthKey)}
    onPrev={() => onMonthChange(shiftMonthKey(currentMonthKey, -1))}
    onNext={() => onMonthChange(shiftMonthKey(currentMonthKey, 1))}
    style={style}
  />
);

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  arrow: {
    width: layout.touchTarget,
    height: layout.touchTarget,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    minHeight: layout.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[4],
    paddingHorizontal: spacing[7],
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: {
    ...typography.text.bodyStrong,
    color: colors.textPrimary,
    flexShrink: 1,
  },
});
