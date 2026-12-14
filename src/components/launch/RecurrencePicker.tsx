import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { RecurrenceType } from '../../types';
import { getRecurrenceOptionKey, RECURRENCE_OPTIONS } from '../../utils/recurrence';
import { Chip } from '../ui';

export interface RecurrenceValue {
  recurrence: RecurrenceType;
  /** Só na recorrência "a cada N meses" */
  customIntervalMonths?: number;
}

interface RecurrencePickerProps {
  value: RecurrenceValue;
  onChange: (value: RecurrenceValue) => void;
  color?: string;
}

/** Frequência da despesa fixa: atalhos (mensal, bimestral…) e "Outra" com N meses. */
export const RecurrencePicker: React.FC<RecurrencePickerProps> = ({
  value,
  onChange,
  color = colors.warning,
}) => {
  const selectedKey = getRecurrenceOptionKey(value.recurrence, value.customIntervalMonths);
  const months = value.customIntervalMonths ?? 4;

  return (
    <View style={styles.container}>
      <View style={styles.chips}>
        {RECURRENCE_OPTIONS.map((option) => (
          <Chip
            key={option.key}
            label={option.label}
            color={color}
            selected={selectedKey === option.key}
            onPress={() =>
              onChange({
                recurrence: option.recurrence,
                customIntervalMonths:
                  option.recurrence === 'personalizada'
                    ? option.months ?? (selectedKey === 'personalizada' ? months : 4)
                    : undefined,
              })
            }
          />
        ))}
      </View>

      {selectedKey === 'personalizada' && (
        <View style={styles.customRow}>
          <Text style={styles.label}>A cada</Text>
          <TextInput
            style={styles.input}
            value={String(months)}
            onChangeText={(text) => {
              const n = parseInt(text.replace(/\D/g, '').slice(0, 2), 10);
              onChange({ recurrence: 'personalizada', customIntervalMonths: n > 0 ? n : 1 });
            }}
            keyboardType="number-pad"
            maxLength={2}
            selectTextOnFocus
            accessibilityLabel="Intervalo em meses"
          />
          <Text style={styles.label}>meses</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing[4],
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
    marginTop: spacing[4],
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  label: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  input: {
    minWidth: 56,
    minHeight: layout.touchTarget,
    textAlign: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
    color: colors.textPrimary,
    ...typography.monetary.body,
  },
});
