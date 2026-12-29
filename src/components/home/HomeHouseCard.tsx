import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFinancial } from '../../context/FinancialContext';
import { useHouseBudget } from '../../hooks/useHouseBudget';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { getCurrentMonthKey } from '../../utils/formatters';
import { HouseBudgetCard } from '../couple/HouseBudgetCard';
import { Card, MoneyText } from '../ui';

interface HomeHouseCardProps {
  /** Casal que divide gastos: só mostra se tiver combinado um orçamento */
  onlyWithBudget?: boolean;
}

/** Orçamento da casa no Início; tocar abre Planejar › A Dois. */
export const HomeHouseCard: React.FC<HomeHouseCardProps> = ({ onlyWithBudget = false }) => {
  const router = useRouter();
  const { dashboardPeriod, isPrivacyMode } = useFinancial();
  const monthKey = dashboardPeriod.monthKey || getCurrentMonthKey();
  const { status } = useHouseBudget(monthKey);
  if (onlyWithBudget && !status.total && status.categories.length === 0) return null;
  return (
    <HouseBudgetCard
      status={status}
      monthKey={monthKey}
      isPrivacyMode={isPrivacyMode}
      maxCategories={3}
      onPress={() =>
        router.push({ pathname: '/goals', params: { tab: 'couple', view: 'summary', at: String(Date.now()) } })
      }
    />
  );
};

/** Quem não tem a renda: o que está nas suas contas, numa linha só. */
export const HomePocketCard: React.FC<{ balance: number }> = ({ balance }) => {
  const router = useRouter();
  const { isPrivacyMode } = useFinancial();
  return (
    <Card
      variant="default"
      padding="md"
      onPress={() => router.push('/(tabs)/cards')}
      accessibilityLabel="Dinheiro com você. Abrir a Carteira"
    >
      <View style={styles.row}>
        <View style={styles.icon}>
          <Ionicons name="wallet-outline" size={layout.iconMd} color={colors.primaryLight} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.title}>Dinheiro com você</Text>
          <Text style={styles.caption}>O que está nas suas contas</Text>
        </View>
        <MoneyText value={balance} privacy={isPrivacyMode} style={styles.value} />
      </View>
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
    backgroundColor: withAlpha(colors.primary, 0.16),
  },
  flex: { flex: 1 },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  value: { ...typography.text.cardTitle, color: colors.textPrimary },
});
