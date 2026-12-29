import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { useTabBarClearance } from '../hooks/useTabBarClearance';
import { TransactionActions } from '../hooks/useTransactionActions';
import { DIALOG_WIDTH } from '../theme/breakpoints';
import { colors } from '../theme/colors';
import { layout, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

interface RepeatUndoToastProps {
  actions: TransactionActions;
}

/**
 * Aviso flutuante depois de "Repetir hoje", com Desfazer. Passe em `overlay` do
 * ScreenContainer para ficar fixo acima da barra de abas (fora da rolagem).
 */
export const RepeatUndoToast: React.FC<RepeatUndoToastProps> = ({ actions }) => {
  const clearance = useTabBarClearance();
  const compact = useBreakpoint() === 'compact';
  const { repeated, undoRepeat } = actions;
  if (!repeated) return null;

  return (
    <Animated.View
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(150)}
      style={[styles.toast, compact ? styles.sides : styles.centered, { bottom: clearance - spacing[6] }]}
      accessibilityLiveRegion="polite"
    >
      <Ionicons name="repeat" size={layout.iconMd} color={colors.income} />
      <Text style={styles.text} numberOfLines={1}>
        {`"${repeated.title}" repetido hoje`}
      </Text>
      <TouchableOpacity
        onPress={() => void undoRepeat()}
        style={styles.undo}
        accessibilityRole="button"
        accessibilityLabel="Desfazer repetição"
      >
        <Text style={styles.undoText}>Desfazer</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    paddingLeft: spacing[6],
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sides: { left: spacing[8], right: spacing[8] },
  centered: { alignSelf: 'center', width: DIALOG_WIDTH },
  text: {
    flex: 1,
    fontSize: typography.size.sm,
    fontWeight: typography.weight.semibold,
    color: colors.textPrimary,
  },
  undo: {
    minHeight: layout.touchTarget,
    minWidth: layout.touchTarget,
    paddingHorizontal: spacing[6],
    alignItems: 'center',
    justifyContent: 'center',
  },
  undoText: {
    fontSize: typography.size.sm,
    fontWeight: typography.weight.bold,
    color: colors.primary,
  },
});
