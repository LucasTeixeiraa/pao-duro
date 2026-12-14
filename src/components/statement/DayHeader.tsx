import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { addDaysToDateString, getTodayDateString } from '../../utils/formatters';

/** "Hoje", "Ontem" ou "12 de nov · qua" */
export function getDayLabel(dateString: string): string {
  const dateOnly = dateString.slice(0, 10);
  const today = getTodayDateString();
  if (dateOnly === today) return 'Hoje';
  if (dateOnly === addDaysToDateString(today, -1)) return 'Ontem';

  const [y, m, d] = dateOnly.split('-').map(Number);
  if (!y || !m || !d) return dateOnly;
  const date = new Date(y, m - 1, d);
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
  const month = date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  const year = y === new Date().getFullYear() ? '' : ` de ${y}`;
  return `${d} de ${month}${year} · ${weekday}`;
}

/** Cabeçalho que separa os lançamentos de cada dia no Extrato. */
export const DayHeader: React.FC<{ date: string }> = ({ date }) => (
  <Text style={styles.text} accessibilityRole="header">
    {getDayLabel(date)}
  </Text>
);

const styles = StyleSheet.create({
  text: {
    ...typography.text.overline,
    color: colors.textSecondary,
    marginTop: spacing[8],
    marginBottom: spacing[3],
  },
});
