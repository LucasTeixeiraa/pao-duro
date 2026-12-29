import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { fromCents } from '../../utils/currencyMath';
import { MoneyText } from '../ui';

interface OverdraftWarningProps {
  overdraft: { accountName: string; balanceAfterCents: number } | null;
  isPrivacyMode: boolean;
}

/** Aviso (não bloqueia): o lançamento deixa a conta de origem negativa. */
export const OverdraftWarning: React.FC<OverdraftWarningProps> = ({ overdraft, isPrivacyMode }) => {
  if (!overdraft) return null;
  return (
    <View style={styles.box} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Ionicons name="warning-outline" size={layout.iconMd} color={colors.warning} />
      <Text style={styles.text}>
        {overdraft.accountName} fica negativa: saldo de{' '}
        <MoneyText
          value={fromCents(Math.abs(overdraft.balanceAfterCents))}
          prefix="−"
          privacy={isPrivacyMode}
          style={styles.value}
        />{' '}
        depois deste lançamento.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[5],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: withAlpha(colors.warning, 0.4),
    backgroundColor: withAlpha(colors.warning, 0.12),
  },
  text: {
    flex: 1,
    ...typography.text.caption,
    color: colors.textPrimary,
  },
  value: {
    color: colors.expense,
    fontWeight: typography.weight.bold,
    fontVariant: ['tabular-nums'],
  },
});
