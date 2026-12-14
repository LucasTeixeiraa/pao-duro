import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { FinancialInsight } from '../types';

interface InsightsWidgetProps {
  insights: FinancialInsight[];
}

export const InsightsWidget: React.FC<InsightsWidgetProps> = ({ insights }) => {
  if (!insights || insights.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Ionicons name="bulb-outline" size={16} color={colors.accentYellow} />
        <Text style={styles.sectionTitle}>Radar Financeiro Inteligente</Text>
      </View>

      <View style={styles.list}>
        {insights.map((item) => (
          <View
            key={item.id}
            style={[styles.card, { borderLeftColor: item.color }]}
          >
            <View
              style={[styles.iconBox, { backgroundColor: `${item.color}20` }]}
            >
              <Ionicons
                name={
                  (item.icon as keyof typeof Ionicons.glyphMap) || 'sparkles'
                }
                size={16}
                color={item.color}
              />
            </View>
            <View style={styles.textBox}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.message}>{item.message}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  list: {
    gap: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 3,
    gap: 10,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  textBox: {
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  message: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 17,
  },
});
