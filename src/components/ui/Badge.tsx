import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { typography } from '../../theme/typography';
import { radius, spacing } from '../../theme/spacing';

// ─── Types ───────────────────────────────────────────────────────────────────

type BadgeSize = 'sm' | 'md';

export interface BadgeProps {
  /** Text content */
  label: string;
  /** Background colour (hex or rgba) */
  color: string;
  /** Size variant */
  size?: BadgeSize;
}

// ─── Size tokens ─────────────────────────────────────────────────────────────

const sizeTokens: Record<BadgeSize, { fontSize: number; px: number; py: number }> = {
  sm: { fontSize: typography.size.xs, px: spacing[4], py: spacing[1] },
  md: { fontSize: typography.size.sm, px: spacing[6], py: spacing[2] },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Derive a soft background by adding alpha to the hex colour.
 * Falls back to 20% opacity if parsing fails.
 */
function softBackground(hex: string): string {
  // If it's already rgba, return as-is
  if (hex.startsWith('rgba')) return hex;
  // Strip leading #
  const clean = hex.replace('#', '');
  // Handle both 3-char and 6-char hex
  let r = 0, g = 0, b = 0;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16);
    g = parseInt(clean[1] + clean[1], 16);
    b = parseInt(clean[2] + clean[2], 16);
  } else if (clean.length === 6) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  }
  return `rgba(${r}, ${g}, ${b}, 0.18)`;
}

// ─── Component ───────────────────────────────────────────────────────────────

export const Badge: React.FC<BadgeProps> = ({ label, color, size = 'md' }) => {
  const { fontSize, px, py } = sizeTokens[size];

  return (
    <View
      style={[
        styles.base,
        {
          backgroundColor: softBackground(color),
          paddingHorizontal: px,
          paddingVertical: py,
        },
      ]}
    >
      <Text style={[styles.label, { color, fontSize }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.full,
    alignSelf: 'flex-start',
  },
  label: {
    fontWeight: typography.weight.semibold,
    letterSpacing: typography.tracking.wide,
  },
});
