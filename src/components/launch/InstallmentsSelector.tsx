import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { fromCents } from '../../utils/currencyMath';
import { Chip, MoneyText } from '../ui';

const OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12];

interface InstallmentsSelectorProps {
  cents: number;
  value: number;
  onChange: (count: number) => void;
}

/** Número de parcelas de uma compra no cartão de crédito. */
export const InstallmentsSelector: React.FC<InstallmentsSelectorProps> = ({
  cents,
  value,
  onChange,
}) => (
  <View>
    <View style={styles.header}>
      <Text style={styles.label}>Parcelas</Text>
      {value > 1 && cents > 0 ? (
        <Text style={styles.preview}>
          {value}x de <MoneyText value={fromCents(Math.round(cents / value))} />
        </Text>
      ) : null}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {OPTIONS.map((count) => (
        <Chip
          key={count}
          label={count === 1 ? 'À vista' : `${count}x`}
          color={colors.secondary}
          selected={value === count}
          onPress={() => onChange(count)}
        />
      ))}
    </ScrollView>
  </View>
);

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing[4],
  },
  label: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  preview: {
    ...typography.monetary.caption,
    color: colors.secondaryLight,
  },
  chips: {
    gap: spacing[4],
    paddingRight: spacing[4],
  },
});
