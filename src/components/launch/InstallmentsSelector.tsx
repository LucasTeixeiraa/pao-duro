import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { fromCents, splitInstallmentCents } from '../../utils/currencyMath';
import { Button, Chip, MoneyText } from '../ui';

const OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12];

interface InstallmentsSelectorProps {
  cents: number;
  value: number;
  onChange: (count: number) => void;
}

/** Mostra o valor de cada parcela; se houver resto, a 1ª parcela aparece à parte. */
const InstallmentsPreview: React.FC<{ cents: number; count: number }> = ({ cents, count }) => {
  const [first, rest] = splitInstallmentCents(cents, count);
  if (first === rest) {
    return (
      <Text style={styles.preview}>
        {count}x de <MoneyText value={fromCents(rest)} />
      </Text>
    );
  }
  return (
    <Text style={styles.preview}>
      1x de <MoneyText value={fromCents(first)} /> + {count - 1}x de <MoneyText value={fromCents(rest)} />
    </Text>
  );
};

/** Número de parcelas de uma compra no cartão de crédito. */
export const InstallmentsSelector: React.FC<InstallmentsSelectorProps> = ({
  cents,
  value,
  onChange,
}) => (
  <View>
    <View style={styles.header}>
      <Text style={styles.label}>Parcelas</Text>
      {value > 1 && cents > 0 ? <InstallmentsPreview cents={cents} count={value} /> : null}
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
    {value > 1 && cents > 0 ? (
      <Button
        label="Cabe no meu mês?"
        icon="help-circle-outline"
        variant="ghost"
        size="sm"
        onPress={() =>
          router.push({ pathname: '/installment-simulator', params: { cents: String(cents), count: String(value) } })
        }
      />
    ) : null}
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
