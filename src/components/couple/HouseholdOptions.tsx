import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { HouseholdEarner } from '../../domain/household';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { SegmentedControl } from '../ui';

export type HouseholdChoice = 'solo' | 'split' | 'single_income';

const OPTIONS: { key: HouseholdChoice; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; text: string }[] = [
  {
    key: 'solo',
    icon: 'person-outline',
    title: 'Só eu',
    text: 'O app é só seu. Nada de divisão nas telas.',
  },
  {
    key: 'split',
    icon: 'people-outline',
    title: 'A dois, cada um com a sua renda',
    text: 'Vocês dividem os gastos em comum pela renda ou meio a meio e acertam as contas depois.',
  },
  {
    key: 'single_income',
    icon: 'home-outline',
    title: 'A dois, com uma renda só',
    text: 'O dinheiro da casa é um só: sem dívida nem acerto. Quem não tem renda também lança gastos.',
  },
];

/** As três formas de usar o app: só eu, dividir ou uma renda só. */
export const HouseholdOptions: React.FC<{ choice: HouseholdChoice; onChange: (choice: HouseholdChoice) => void }> = ({
  choice,
  onChange,
}) => (
  <View style={styles.list}>
    {OPTIONS.map((option) => {
      const selected = option.key === choice;
      return (
        <TouchableOpacity
          key={option.key}
          style={[styles.option, selected && styles.optionSelected]}
          onPress={() => {
            void Haptics.selectionAsync();
            onChange(option.key);
          }}
          activeOpacity={0.8}
          accessibilityRole="radio"
          accessibilityState={{ selected }}
          accessibilityLabel={`${option.title}. ${option.text}`}
        >
          <Ionicons
            name={option.icon}
            size={layout.iconMd}
            color={selected ? colors.coupleLight : colors.textSecondary}
          />
          <View style={styles.flex}>
            <Text style={styles.title}>{option.title}</Text>
            <Text style={styles.caption}>{option.text}</Text>
          </View>
          <Ionicons
            name={selected ? 'radio-button-on' : 'radio-button-off'}
            size={layout.iconMd}
            color={selected ? colors.coupleLight : colors.textMuted}
          />
        </TouchableOpacity>
      );
    })}
  </View>
);

/** Com uma renda só: de quem ela é. */
export const EarnerChoice: React.FC<{
  value: HouseholdEarner;
  onChange: (earner: HouseholdEarner) => void;
  partnerLabel: string;
}> = ({ value, onChange, partnerLabel }) => (
  <View style={styles.block}>
    <Text style={styles.label}>Quem tem a renda?</Text>
    <SegmentedControl<HouseholdEarner>
      options={[
        { key: 'me', label: 'Eu', color: colors.coupleLight },
        { key: 'partner', label: partnerLabel, color: colors.coupleLight },
      ]}
      value={value}
      onChange={onChange}
      accessibilityLabel="Quem tem a renda"
    />
  </View>
);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: spacing[6] },
  block: { gap: spacing[4] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    minHeight: 64,
    padding: spacing[7],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionSelected: { borderColor: colors.couple, backgroundColor: colors.coupleSoft },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  label: { ...typography.text.caption, color: colors.textPrimary, fontWeight: typography.weight.bold },
});
