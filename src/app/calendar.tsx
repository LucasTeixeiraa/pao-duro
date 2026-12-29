import React, { useState } from 'react';
import {
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MonthSelector } from '../components/MonthSelector';
import { CalendarDayDetails } from '../components/calendar/CalendarDayDetails';
import { ScreenContainer } from '../components/ScreenContainer';
import { ScreenHeader } from '../components/ui';
import { TransactionActionModals } from '../components/TransactionActionModals';
import { useTransactionActions } from '../hooks/useTransactionActions';
import { useFinancial } from '../context/FinancialContext';
import { colors } from '../theme/colors';
import { layout, spacing } from '../theme/spacing';
import { getSkipsOf } from '../utils/recurrence';

const weekDayLabels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export default function FinancialCalendarScreen() {
  const router = useRouter();
  const {
    selectedMonth,
    setSelectedMonth,
    cashFlowDays,
    isPrivacyMode,
    transactions,
    fixedExpenses,
    unskipFixedExpenseDates,
  } = useFinancial();
  const actions = useTransactionActions();
  const openTransaction = (id: string) => {
    const tx = transactions.find((t) => t.id === id);
    if (tx) actions.setEditing(tx);
  };

  const unskip = (fixedExpenseId: string, dueDate: string) => {
    const fe = fixedExpenses.find((f) => f.id === fixedExpenseId);
    if (!fe) return;
    unskipFixedExpenseDates(fe.id, getSkipsOf(fe, dueDate)).catch((err) =>
      Alert.alert('Não foi possível desfazer', err instanceof Error ? err.message : 'Tente novamente.')
    );
  };

  const [selectedDayNumber, setSelectedDayNumber] = useState<number>(() => {
    const today = new Date();
    return today.getDate();
  });

  const selectedDay =
    cashFlowDays.find((d) => d.dayNumber === selectedDayNumber) ||
    cashFlowDays[0];

  // Calcula o primeiro dia da semana do mês para preencher espaços vazios
  const parts = selectedMonth.split('-');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay(); // 0 = Domingo

  // Uma linha por semana, sempre com 7 células: quebrar por largura (100/7%) sobrava num arredondamento
  // e empurrava o sábado para a linha de baixo
  const cells = [...Array.from({ length: firstDayOfWeek }, () => null), ...cashFlowDays];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, week) =>
    Array.from({ length: 7 }, (__, weekday) => cells[week * 7 + weekday] ?? null)
  );

  return (
    <ScreenContainer>
      <ScreenHeader title="Calendário" subtitle="Contas e faturas do mês" onBack={() => router.back()} />

      <MonthSelector currentMonthKey={selectedMonth} onMonthChange={setSelectedMonth} style={styles.monthSelector} />

      {/* Grid do Calendário */}
      <View style={styles.calendarCard}>
        {/* Cabeçalho dos dias da semana */}
        <View style={styles.weekDaysRow}>
          {weekDayLabels.map((w) => (
            <Text key={w} style={styles.weekDayLabel}>
              {w}
            </Text>
          ))}
        </View>

        {/* Grade de Dias */}
        <View>
          {weeks.map((week, weekIndex) => (
            <View key={weekIndex} style={styles.week}>
              {week.map((day, weekday) => {
                if (!day) return <View key={`blank-${weekday}`} style={styles.dayCell} />;
                const isSelected = day.dayNumber === selectedDayNumber;
                const hasIncome = day.items.some((i) => i.type === 'income');
                const hasExpense = day.items.some((i) => i.type !== 'income' && !i.isSkipped);

                return (
                  <TouchableOpacity
                    key={day.date}
                    style={[
                      styles.dayCell,
                      isSelected && styles.dayCellSelected,
                      day.isToday && !isSelected && styles.dayCellToday,
                    ]}
                    onPress={() => setSelectedDayNumber(day.dayNumber)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`Dia ${day.dayNumber}${day.items.length ? `, ${day.items.length} ${day.items.length === 1 ? 'item' : 'itens'}` : ''}`}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        day.isToday && styles.dayTextToday,
                        // Por último: no dia de hoje escolhido, o texto precisa ler sobre o fundo verde
                        isSelected && styles.dayTextSelected,
                      ]}
                    >
                      {day.dayNumber}
                    </Text>

                    {/* Pontos de Lançamento / Obrigações */}
                    <View style={styles.dotsRow}>
                      {hasIncome && (
                        <View
                          style={[
                            styles.dot,
                            { backgroundColor: isSelected ? colors.onPrimary : colors.income },
                          ]}
                        />
                      )}
                      {hasExpense && (
                        <View
                          style={[
                            styles.dot,
                            { backgroundColor: isSelected ? colors.onPrimary : colors.expense },
                          ]}
                        />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      </View>

      {/* Detalhes do Dia Selecionado */}
      {selectedDay && (
        <CalendarDayDetails
          selectedDay={selectedDay}
          parts={parts}
          isPrivacyMode={isPrivacyMode}
          onPressTransaction={openTransaction}
          onUnskip={unskip}
        />
      )}
      <TransactionActionModals actions={actions} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  monthSelector: {
    marginBottom: spacing[8],
  },
  calendarCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
  },
  weekDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 8,
  },
  weekDayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
  },
  week: {
    flexDirection: 'row',
  },
  dayCell: {
    flex: 1,
    height: layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  dayCellToday: {
    borderWidth: 1,
    borderColor: colors.primaryLight,
  },
  dayCellSelected: {
    backgroundColor: colors.primary,
  },
  dayText: {
    fontSize: 13,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  dayTextToday: {
    color: colors.primaryLight,
    fontWeight: '700',
  },
  dayTextSelected: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 2,
    marginTop: 2,
    height: 4,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
