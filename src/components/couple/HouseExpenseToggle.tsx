import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { HouseFunding } from '../../domain/household';
import { usePartnerName } from '../../hooks/usePartnerName';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Card, SegmentedControl, Switch } from '../ui';

const FUNDING = [
  { key: 'house', label: 'Conta da casa', color: colors.coupleLight },
  { key: 'received', label: 'Dinheiro que recebi', color: colors.coupleLight },
] as const;

interface HouseExpenseToggleProps {
  value: boolean;
  onChange: (value: boolean) => void;
  /** Só para quem não tem a renda: de onde saiu o dinheiro */
  funding?: HouseFunding;
  onChangeFunding?: (funding: HouseFunding) => void;
}

/** Casal com uma renda só: o gasto é da casa (os dois veem) ou só meu. Não há divisão. */
export const HouseExpenseToggle: React.FC<HouseExpenseToggleProps> = ({ value, onChange, funding, onChangeFunding }) => {
  const partnerName = usePartnerName();
  const chooses = value && funding !== undefined && onChangeFunding !== undefined;
  return (
    <Card variant={value ? 'highlight' : 'default'} accent={colors.couple} padding="md">
      <View style={styles.row}>
        <View style={styles.icon}>
          <Ionicons name="home" size={layout.iconMd} color={colors.coupleLight} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.title}>Gasto da casa</Text>
          <Text style={styles.hint}>
            {value ? `Entra no orçamento da casa e ${partnerName} vê` : `Só seu: ${partnerName} não vê`}
          </Text>
        </View>
        <Switch
          value={value}
          onValueChange={onChange}
          trackColor={{ false: colors.border, true: colors.coupleDark }}
          thumbColor={value ? colors.coupleLight : colors.textMuted}
          accessibilityLabel="Gasto da casa"
        />
      </View>
      {chooses ? (
        <View style={styles.funding}>
          <Text style={styles.label}>De onde saiu o dinheiro?</Text>
          <SegmentedControl
            options={FUNDING}
            value={funding}
            onChange={onChangeFunding}
            accessibilityLabel="De onde saiu o dinheiro"
          />
          <Text style={styles.hint}>
            {funding === 'house'
              ? `Sai da conta da casa, no celular de ${partnerName}. Suas contas não mudam.`
              : 'Sai da sua conta. Para a casa não desconta de novo.'}
          </Text>
        </View>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[6] },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.coupleSoft,
  },
  flex: { flex: 1 },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  hint: { ...typography.text.caption, color: colors.textSecondary },
  label: { ...typography.text.caption, color: colors.textSecondary, fontWeight: typography.weight.bold },
  funding: { gap: spacing[4], marginTop: spacing[6] },
});
