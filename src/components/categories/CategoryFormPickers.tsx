import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CATEGORY_PALETTE } from '../../constants/icons';
import { colors } from '../../theme/colors';
import { CategoryClassification } from '../../types';

const CLASSIFICATIONS = [
  { type: 'despesa_variavel' as const, label: 'Desp. Variável', activeColor: colors.accentYellow },
  { type: 'despesa_fixa' as const, label: 'Desp. Fixa', activeColor: colors.primaryLight },
  { type: 'receita' as const, label: 'Receita', activeColor: colors.income },
];

/** Tipo da categoria (variável, fixa ou receita) em três botões lado a lado. */
export function CategoryClassificationSelector({
  value,
  onChange,
}: {
  value: CategoryClassification;
  onChange: (next: CategoryClassification) => void;
}) {
  return (
    <View style={styles.classificationRow}>
      {CLASSIFICATIONS.map((item) => {
        const isSelected = value === item.type;
        return (
          <TouchableOpacity
            key={item.type}
            style={[
              styles.classificationButton,
              isSelected && {
                borderColor: item.activeColor,
                backgroundColor: `${item.activeColor}1F`,
              },
            ]}
            onPress={() => onChange(item.type)}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.classificationText,
                isSelected && { color: item.activeColor, fontWeight: '700' },
              ]}
              numberOfLines={1}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** Grade com a paleta de cores de identificação da categoria. */
export function CategoryColorGrid({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  return (
    <View style={styles.colorGrid}>
      {CATEGORY_PALETTE.map((colorHex) => {
        const isSelected = value === colorHex;
        return (
          <TouchableOpacity
            key={colorHex}
            style={[
              styles.colorCircle,
              { backgroundColor: colorHex },
              isSelected && styles.colorCircleSelected,
            ]}
            onPress={() => onChange(colorHex)}
            activeOpacity={0.8}
          >
            {isSelected && <Ionicons name="checkmark" size={16} color={colors.onAccent} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  classificationRow: {
    flexDirection: 'row',
    gap: 8,
  },
  classificationButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  classificationText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  colorCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorCircleSelected: {
    borderWidth: 2,
    borderColor: colors.onAccent,
    transform: [{ scale: 1.15 }],
  },
});
