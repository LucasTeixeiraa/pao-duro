import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { getCategoryIcons } from '../../constants/icons';
import { colors } from '../../theme/colors';
import { CategoryClassification } from '../../types';

interface CategoryIconPickerProps {
  classification: CategoryClassification;
  value: string;
  color: string;
  onChange: (icon: string) => void;
}

/** Grade de ícones Google Material; as opções mudam entre receita e despesa. */
export const CategoryIconPicker: React.FC<CategoryIconPickerProps> = ({
  classification,
  value,
  color,
  onChange,
}) => {
  const options = useMemo(() => {
    const list = getCategoryIcons(classification);
    // Ícone atual fora da lista (ex.: categoria antiga) continua visível e selecionado
    return list.some((i) => i.name === value) ? list : [{ name: value, label: 'Atual' }, ...list];
  }, [classification, value]);

  return (
    <View style={styles.grid}>
      {options.map((item) => {
        const selected = value === item.name;
        return (
          <TouchableOpacity
            key={item.name}
            style={[
              styles.option,
              selected && { borderColor: color, backgroundColor: `${color}25` },
            ]}
            onPress={() => onChange(item.name)}
            activeOpacity={0.7}
            accessibilityLabel={`Ícone ${item.label}`}
            accessibilityState={{ selected }}
          >
            <MaterialIcons
              name={item.name as keyof typeof MaterialIcons.glyphMap}
              size={22}
              color={selected ? color : colors.textSecondary}
            />
            <Text
              style={[styles.label, selected && { color: colors.textPrimary, fontWeight: '700' }]}
              numberOfLines={1}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 4,
  },
  option: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 4,
    // 4 por linha na grade
    width: '23%',
  },
  label: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 4,
  },
});
