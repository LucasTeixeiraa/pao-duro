import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useOpenInstallments } from '../../hooks/useCommitments';
import { colors, withAlpha } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { fromCents } from '../../utils/currencyMath';
import { Card, MoneyText } from '../ui';

const MAX_MONTHS = 6;
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const monthLabel = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]}/${month.slice(2, 4)}`;

/** Quanto das próximas faturas já está comprometido com parcelas, mês a mês. */
export const OpenInstallmentsCard: React.FC<{ isPrivacyMode: boolean }> = ({ isPrivacyMode }) => {
  const { totalCents, months, groups } = useOpenInstallments();
  if (totalCents === 0) return null;

  const shown = months.slice(0, MAX_MONTHS);
  const peak = Math.max(...shown.map((m) => m.cents));

  return (
    <Card variant="default" style={styles.card}>
      <Text style={styles.overline}>Parcelas em aberto</Text>
      <MoneyText value={fromCents(totalCents)} privacy={isPrivacyMode} style={styles.total} />
      <Text style={styles.caption}>
        {groups.length === 1
          ? '1 compra parcelada ainda vai cair nas próximas faturas.'
          : `${groups.length} compras parceladas ainda vão cair nas próximas faturas.`}
      </Text>
      <View style={styles.months}>
        {shown.map((m) => (
          <View key={m.month} style={styles.monthRow}>
            <Text style={styles.monthLabel}>{monthLabel(m.month)}</Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.max(4, (m.cents / peak) * 100)}%` }]} />
            </View>
            <MoneyText value={fromCents(m.cents)} privacy={isPrivacyMode} style={styles.monthValue} />
          </View>
        ))}
      </View>
      {months.length > MAX_MONTHS ? (
        <Text style={styles.caption}>E mais {months.length - MAX_MONTHS} meses depois.</Text>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  card: { gap: spacing[2] },
  overline: { ...typography.text.overline, color: colors.textMuted },
  total: { ...typography.monetary.subtitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  months: { gap: spacing[3], marginTop: spacing[4] },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[4] },
  monthLabel: { ...typography.text.caption, color: colors.textMuted, width: 52 },
  track: { flex: 1, height: 8, borderRadius: radius.full, backgroundColor: withAlpha(colors.textMuted, 0.15) },
  fill: { height: 8, borderRadius: radius.full, backgroundColor: colors.primary },
  monthValue: { ...typography.monetary.caption, color: colors.textPrimary, minWidth: 96, textAlign: 'right' },
});
