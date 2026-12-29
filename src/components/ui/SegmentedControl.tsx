import React from 'react';
import { StyleProp, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

export interface SegmentOption<T extends string> {
  key: T;
  label: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  /** Cor do segmento quando selecionado (padrão: texto primário) */
  color?: string;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (key: T) => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** Seletor de 2 a 4 opções mutuamente exclusivas (tipo de lançamento, modo de visão, abas internas). */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  return (
    <View
      style={[styles.track, style]}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map((option) => {
        const selected = option.key === value;
        const tint = selected ? option.color ?? colors.textPrimary : colors.textSecondary;
        return (
          <TouchableOpacity
            key={option.key}
            style={[styles.segment, selected && styles.segmentSelected]}
            onPress={() => {
              if (selected) return;
              void Haptics.selectionAsync();
              onChange(option.key);
            }}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
          >
            {option.icon ? <Ionicons name={option.icon} size={layout.iconSm} color={tint} /> : null}
            <Text style={[styles.label, { color: tint }]} numberOfLines={1}>
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing[2],
    gap: spacing[2],
  },
  segment: {
    flex: 1,
    minHeight: layout.touchTarget - spacing[4],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[2],
    borderRadius: radius.sm,
    paddingHorizontal: spacing[3],
  },
  segmentSelected: {
    backgroundColor: colors.surfaceElevated,
  },
  label: {
    ...typography.text.caption,
    fontWeight: typography.weight.bold,
  },
});
