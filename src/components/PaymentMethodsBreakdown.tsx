import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, withAlpha } from '../theme/colors';
import { PaymentMethodExpense } from '../types';
import { formatPercentage } from '../utils/formatters';
import { MoneyText } from './ui';

interface PaymentMethodsBreakdownProps {
  data: PaymentMethodExpense[];
  isPrivacyMode?: boolean;
  periodLabel?: string;
}

export const PaymentMethodsBreakdown: React.FC<PaymentMethodsBreakdownProps> = ({
  data,
  isPrivacyMode = false,
  periodLabel,
}) => {
  if (!data || data.length === 0) {
    return null;
  }

  const getMethodIcon = (name: string, customIcon?: string): keyof typeof Ionicons.glyphMap => {
    if (customIcon && customIcon in Ionicons.glyphMap) {
      return customIcon as keyof typeof Ionicons.glyphMap;
    }
    const lower = name.toLowerCase();
    if (lower.includes('cartão') || lower.includes('crédito') || lower.includes('debito')) {
      return 'card-outline';
    }
    if (lower.includes('pix')) {
      return 'flash-outline';
    }
    if (lower.includes('dinheiro') || lower.includes('espécie')) {
      return 'cash-outline';
    }
    if (lower.includes('boleto')) {
      return 'barcode-outline';
    }
    return 'wallet-outline';
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="wallet-outline" size={18} color={colors.accentYellow} />
          <Text style={styles.title}>Gastos por Forma de Pagamento</Text>
        </View>
        <Text style={styles.subtitle}>
          {periodLabel
            ? `Distribuição de despesas em ${periodLabel}`
            : 'Distribuição de despesas no período'}
        </Text>
      </View>

      <View style={styles.list}>
        {data.map((item, index) => {
          const iconName = getMethodIcon(item.name, item.icon);
          const barColor = item.color || colors.primaryLight;

          return (
            <View key={`${item.name}-${index}`} style={styles.itemRow}>
              <View style={styles.itemTop}>
                <View style={styles.itemLeft}>
                  <View style={[styles.iconBox, { backgroundColor: withAlpha(barColor, 0.13) }]}>
                    <Ionicons name={iconName} size={15} color={barColor} />
                  </View>
                  <View>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemCount}>
                      {item.transactionCount}{' '}
                      {item.transactionCount === 1 ? 'lançamento' : 'lançamentos'}
                    </Text>
                  </View>
                </View>

                <View style={styles.itemRight}>
                  <MoneyText value={item.amount} privacy={isPrivacyMode} style={styles.itemAmount} />
                  <Text style={styles.itemPercent}>
                    {formatPercentage(item.percentage, 2)}
                  </Text>
                </View>
              </View>

              {/* Barra de Progresso */}
              <View style={styles.progressBarTrack}>
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      width: `${Math.min(item.percentage, 100)}%`,
                      backgroundColor: barColor,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    marginBottom: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  list: {
    gap: 12,
  },
  itemRow: {
    gap: 6,
  },
  itemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemName: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  itemCount: {
    fontSize: 10,
    color: colors.textMuted,
  },
  itemRight: {
    alignItems: 'flex-end',
  },
  itemAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  itemPercent: {
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '500',
  },
  progressBarTrack: {
    height: 5,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
});
