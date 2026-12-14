import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useFinancial } from '../../context/FinancialContext';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import {
  formatMonthYearBR,
  getCurrentMonthKey,
} from '../../utils/formatters';
import { AppLogo, IconButton, MoneyText, ScreenHeader, Skeleton } from '../ui';

/** Cabeçalho da tela Lançar: marca, atalhos (câmera e privacidade) e o resumo do mês corrente. */
export const LaunchHeader: React.FC = () => {
  const router = useRouter();
  const { currentMonthSummary, isLoading, isPrivacyMode, togglePrivacyMode } = useFinancial();

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Lançar"
        subtitle={formatMonthYearBR(getCurrentMonthKey())}
        left={<AppLogo size={32} />}
        style={styles.header}
        right={
          <>
            <IconButton
              icon="scan-outline"
              variant="ghost"
              onPress={() => router.push('/scanner')}
              accessibilityLabel="Ler comprovante com a câmera"
            />
            <IconButton
              icon={isPrivacyMode ? 'eye-off-outline' : 'eye-outline'}
              variant="ghost"
              color={isPrivacyMode ? colors.primary : colors.textPrimary}
              onPress={() => void togglePrivacyMode()}
              accessibilityLabel={isPrivacyMode ? 'Mostrar valores' : 'Ocultar valores'}
            />
          </>
        }
      />
      {isLoading ? (
        <View style={styles.strip}>
          <Skeleton width={150} height={14} />
          <Skeleton width={150} height={14} />
        </View>
      ) : (
        <View style={styles.strip}>
          <Text style={styles.stripText}>
            Gasto no mês{' '}
            <MoneyText value={currentMonthSummary.totalExpense} privacy={isPrivacyMode} color={colors.expense} />
          </Text>
          <Text style={styles.stripText}>
            Saldo do mês{' '}
            <MoneyText
              value={currentMonthSummary.netBalance}
              privacy={isPrivacyMode}
              color={currentMonthSummary.netBalance >= 0 ? colors.income : colors.expense}
            />
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing[2],
  },
  header: {
    paddingHorizontal: 0,
  },
  strip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing[6],
  },
  stripText: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
});
