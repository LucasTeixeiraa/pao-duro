import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { usePartnerName } from '../../hooks/usePartnerName';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { SharedExpenseSummary } from '../../types';
import { formatCurrency, formatPercentage, maskValue } from '../../utils/formatters';
import { Card, MoneyText } from '../ui';

interface CoupleBalanceCardProps {
  summary: SharedExpenseSummary | null;
  isPrivacyMode: boolean;
  onPress: () => void;
}

/** Resumo do acerto do casal no mês. Só deve ser renderizado com conta compartilhada ativa. */
export const CoupleBalanceCard: React.FC<CoupleBalanceCardProps> = ({
  summary,
  isPrivacyMode,
  onPress,
}) => {
  const partnerName = usePartnerName();
  const settled = summary?.settlement.status === 'settled';
  const receiver = summary?.netReceiver ?? 'none';
  const amount = maskValue(formatCurrency(summary?.netAmount ?? 0), isPrivacyMode);

  let headline = 'Tudo em dia';
  let detail = 'Ninguém deve nada neste mês';
  let tint: string = colors.coupleLight;
  if (settled) {
    headline = 'Mês quitado';
    detail = 'O acerto deste mês já foi feito';
    tint = colors.income;
  } else if (receiver === 'me') {
    headline = `Você recebe ${amount}`;
    detail = 'no acerto do mês';
    tint = colors.income;
  } else if (receiver === 'partner') {
    headline = `Você paga ${amount}`;
    detail = 'no acerto do mês';
    tint = colors.expense;
  }

  const myPct = formatPercentage(summary?.settlement.myWeightPct ?? 50, 2);
  const partnerPct = formatPercentage(summary?.settlement.partnerWeightPct ?? 50, 2);

  return (
    <Card
      variant="highlight"
      accent={colors.couple}
      onPress={onPress}
      accessibilityLabel={`A Dois: ${headline}, ${detail}. Toque para abrir o acerto.`}
    >
      <View style={styles.row}>
        <View style={styles.icon}>
          <Ionicons name="people" size={layout.iconMd} color={colors.coupleLight} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.overline}>A Dois</Text>
          <Text style={[styles.headline, { color: tint }]} numberOfLines={1} adjustsFontSizeToFit>
            {!settled && receiver === 'me' ? (
              <>
                Você recebe <MoneyText value={summary?.netAmount ?? 0} privacy={isPrivacyMode} />
              </>
            ) : !settled && receiver === 'partner' ? (
              <>
                Você paga <MoneyText value={summary?.netAmount ?? 0} privacy={isPrivacyMode} />
              </>
            ) : (
              headline
            )}
          </Text>
          <Text style={styles.detail} numberOfLines={1}>
            {detail} · rateio {myPct} você / {partnerPct} {partnerName}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={layout.iconSm} color={colors.textMuted} />
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.coupleSoft,
  },
  texts: {
    flex: 1,
  },
  overline: {
    ...typography.text.overline,
    color: colors.coupleLight,
  },
  headline: {
    ...typography.monetary.subtitle,
  },
  detail: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
});
