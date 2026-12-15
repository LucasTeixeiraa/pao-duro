import React, { useEffect, useMemo, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radius } from '../../theme/spacing';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ProgressBarProps {
  /** 0–100 */
  progress: number;
  /** Fill colour (hex or rgba) */
  color: string;
  /** Cor do trilho (padrão: surfaceSubtle). Útil para a barra aparecer em 0% */
  trackColor?: string;
  /** Track height in dp (default 8) */
  height?: number;
  /** Show percentage label to the right */
  showLabel?: boolean;
}

// ─── Component ───────────────────────────────────────────────────────────────

export const ProgressBar: React.FC<ProgressBarProps> = ({
  progress,
  color,
  trackColor,
  height = 8,
  showLabel = false,
}) => {
  const clamped = Math.min(100, Math.max(0, progress));

  // Animated.Value is statefully preserved across renders without reading ref during render
  const [animValue] = useState(() => new Animated.Value(clamped));

  const width = useMemo(
    () =>
      animValue.interpolate({
        inputRange: [0, 100],
        outputRange: ['0%', '100%'],
      }),
    [animValue],
  );

  useEffect(() => {
    Animated.timing(animValue, {
      toValue: clamped,
      duration: 500,
      useNativeDriver: false,
    }).start();
  }, [animValue, clamped]);

  return (
    <View style={styles.wrapper}>
      <View style={[styles.track, { height, borderRadius: radius.full }, trackColor ? { backgroundColor: trackColor } : null]}>
        <Animated.View
          style={[
            styles.fill,
            {
              width,
              height,
              borderRadius: radius.full,
              backgroundColor: color,
            },
          ]}
        />
      </View>
      {showLabel && (
        <Text style={styles.label}>{Math.round(clamped)}%</Text>
      )}
    </View>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  track: {
    flex: 1,
    backgroundColor: colors.surfaceSubtle,
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  label: {
    color: colors.textSecondary,
    fontSize: typography.size.sm,
    fontWeight: typography.weight.medium,
    minWidth: 34,
    textAlign: 'right',
  },
});
