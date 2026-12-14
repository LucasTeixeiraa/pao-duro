import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useFinancial } from '../../context/FinancialContext';
import { resolveMonthToOffer } from '../../domain/closures';
import { useMonthCloseDay } from '../../hooks/useMonthCloseDay';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatMonthYearBR, getTodayDateString } from '../../utils/formatters';
import { Card } from '../ui';

/**
 * Card "Fechar <mês>" do Início: aparece a partir do dia de fechamento e, no mês
 * seguinte, até o dia 7, enquanto o mês não for fechado.
 */
export const MonthCloseCard: React.FC = () => {
  const router = useRouter();
  const { closures } = useFinancial();
  const [setting] = useMonthCloseDay();
  const today = getTodayDateString().slice(0, 10);

  const month = useMemo(() => {
    const closedMonths = closures
      .filter((c) => c.kind === 'month_close' && c.status === 'confirmed')
      .map((c) => c.periodStart.slice(0, 7));
    return resolveMonthToOffer({ setting, today, closedMonths });
  }, [closures, setting, today]);

  if (!month) return null;
  // "novembro": o mesmo texto no rótulo de acessibilidade e na tela
  const name = formatMonthYearBR(month).split(' ')[0].toLowerCase();
  const isPrevious = month < today.slice(0, 7);

  return (
    <Card
      variant="highlight"
      accent={colors.income}
      onPress={() => router.push({ pathname: '/month-close', params: { month } })}
      accessibilityLabel={`Fechar ${name}`}
    >
      <View style={styles.row}>
        <Ionicons name="lock-closed-outline" size={layout.iconMd} color={colors.income} />
        <View style={styles.body}>
          <Text style={styles.title}>Fechar {name}</Text>
          <Text style={styles.caption}>
            {isPrevious
              ? 'O mês passado ainda está aberto. Confira contas, faturas e saldos e veja quanto sobrou.'
              : 'Chegou a data de fechamento. Confira contas, faturas e saldos e veja quanto sobrou.'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={layout.iconSm} color={colors.textSecondary} />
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
  body: {
    flex: 1,
    gap: spacing[1],
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
});
