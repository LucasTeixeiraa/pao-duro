import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { MonthSelector } from '../components/MonthSelector';
import { CalendarDayDetails } from '../components/calendar/CalendarDayDetails';
import { ScreenContainer } from '../components/ScreenContainer';
import { useFinancial } from '../context/FinancialContext';
import { colors } from '../theme/colors';
import { layout } from '../theme/spacing';

const weekDayLabels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export default function FinancialCalendarScreen() {
  const router = useRouter();
  const {
    selectedMonth,
    setSelectedMonth,
    cashFlowDays,
    isPrivacyMode,
  } = useFinancial();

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

  // Dias em branco antes do dia 1
  const leadingBlanks = Array.from({ length: firstDayOfWeek });

  return (
    <ScreenContainer>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Calendário Financeiro</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Seletor de Mês */}
      <MonthSelector
        currentMonthKey={selectedMonth}
        onMonthChange={setSelectedMonth}
      />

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
        <View style={styles.daysGrid}>
          {leadingBlanks.map((_, idx) => (
            <View key={`blank-${idx}`} style={styles.dayCellBlank} />
          ))}

          {cashFlowDays.map((day) => {
            const isSelected = day.dayNumber === selectedDayNumber;
            const hasIncome = day.items.some((i) => i.type === 'income');
            const hasExpense = day.items.some((i) => i.type !== 'income');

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
                    isSelected && styles.dayTextSelected,
                    day.isToday && styles.dayTextToday,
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
                        { backgroundColor: colors.income },
                      ]}
                    />
                  )}
                  {hasExpense && (
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: colors.expense },
                      ]}
                    />
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Detalhes do Dia Selecionado */}
      {/* Detalhes do Dia Selecionado */}
      {selectedDay && (
        <CalendarDayDetails
          selectedDay={selectedDay}
          parts={parts}
          isPrivacyMode={isPrivacyMode}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingTop: 8,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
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
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellBlank: {
    width: `${100 / 7}%`,
    height: layout.touchTarget,
  },
  dayCell: {
    width: `${100 / 7}%`,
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
    color: colors.onAccent,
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
