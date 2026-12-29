import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { MoneyText } from '../ui';
import { FixedPill, LaunchFixedButton } from '../launch/FixedLaunchSheet';
import { colors } from '../../theme/colors';
import { CashFlowCalendarDay } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';

interface CalendarDayDetailsProps {
  selectedDay: CashFlowCalendarDay;
  /** Partes de AAAA-MM do mês exibido ([ano, mês]) */
  parts: string[];
  isPrivacyMode: boolean;
  /** Toque num lançamento real (abre edição/exclusão) */
  onPressTransaction?: (transactionId: string) => void;
  /** Volta a cobrar uma conta fixa ignorada */
  onUnskip: (fixedExpenseId: string, dueDate: string) => void;
}

/** Detalhes do dia selecionado no calendário: saldo líquido e itens previstos/lançados. */
export const CalendarDayDetails: React.FC<CalendarDayDetailsProps> = ({
  selectedDay,
  parts,
  isPrivacyMode,
  onPressTransaction,
  onUnskip,
}) => {
  const dayNetCents =
    toCents(selectedDay.totalScheduledIncome) - toCents(selectedDay.totalScheduledExpense);

  return (
  <View style={styles.dayDetailsCard}>
    <View style={styles.dayDetailsHeader}>
      <View>
        <Text style={styles.dayDetailsTitle}>
          Dia {selectedDay.dayNumber} de {parts[1]}/{parts[0]}
        </Text>
        <Text style={styles.dayDetailsSubtitle}>
          {selectedDay.isToday
            ? 'Hoje · contas e lançamentos'
            : 'Movimentações previstas'}
        </Text>
      </View>

      <View style={styles.daySummaryBadge}>
        <Text style={styles.daySummaryLabel}>Total do dia</Text>
        <MoneyText
          value={fromCents(dayNetCents)}
          signed
          privacy={isPrivacyMode}
          style={[
            styles.daySummaryAmount,
            {
              // Saldo líquido do dia: entradas − saídas
              color:
                dayNetCents > 0
                  ? colors.income
                  : dayNetCents < 0
                    ? colors.expense
                    : colors.textSecondary,
            },
          ]}
        />
      </View>
    </View>

    {/* Lista de Itens do Dia */}
    {selectedDay.items.length > 0 ? (
      <FlatList
        data={selectedDay.items}
        keyExtractor={(item) => item.id}
        scrollEnabled={false}
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.itemRow, pressed && item.transactionId ? styles.itemPressed : null]}
            disabled={!item.transactionId || !onPressTransaction}
            onPress={() => item.transactionId && onPressTransaction?.(item.transactionId)}
            accessibilityRole={item.transactionId ? 'button' : undefined}
            accessibilityHint={item.transactionId ? 'Abre o lançamento para editar ou excluir' : undefined}
          >
            <View style={[styles.itemLeft, item.isSkipped && styles.skipped]}>
              <View
                style={[
                  styles.itemDot,
                  {
                    backgroundColor:
                      item.type === 'income'
                        ? colors.income
                        : colors.expense,
                  },
                ]}
              />
              <View>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemCategory}>
                  {item.isSkipped
                    ? 'Ignorada: não vai ser cobrada'
                    : item.type === 'credit_card_invoice'
                    ? 'Vencimento da fatura'
                    : item.type === 'income'
                    ? 'Receita'
                    : 'Despesa'}
                </Text>
              </View>
            </View>

            <View style={[styles.itemRight, item.isSkipped && styles.skipped]}>
              {item.amount > 0 ? (
                <MoneyText
                  value={item.amount}
                  prefix={item.type === 'income' ? '+' : '-'}
                  privacy={isPrivacyMode}
                  style={[
                    styles.itemAmount,
                    {
                      color:
                        item.type === 'income'
                          ? colors.income
                          : colors.expense,
                    },
                  ]}
                />
              ) : (
                <Text style={styles.itemPendingText}>A Fechar</Text>
              )}
              {item.isPaidOrLaunched && (
                <Text style={styles.launchedBadge}>Registrado</Text>
              )}
            </View>
            {item.fixedExpenseId && item.isSkipped ? (
              <FixedPill
                quiet
                label="Desfazer"
                accessibilityLabel={`Voltar a cobrar ${item.title}`}
                onPress={() => onUnskip(item.fixedExpenseId!, item.dueDate)}
              />
            ) : item.fixedExpenseId && !item.isPaidOrLaunched ? (
              <LaunchFixedButton fixedExpenseId={item.fixedExpenseId} dueDate={item.dueDate} title={item.title} />
            ) : null}
          </Pressable>
        )}
      />
    ) : (
      <View style={styles.emptyDayBox}>
        <Ionicons
          name="calendar-outline"
          size={28}
          color={colors.textMuted}
        />
        <Text style={styles.emptyDayText}>
          Nenhum lançamento ou vencimento programado para este dia.
        </Text>
      </View>
    )}
  </View>
  );
};

const styles = StyleSheet.create({
  dayDetailsCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 20,
  },
  dayDetailsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 12,
  },
  dayDetailsTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  dayDetailsSubtitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  daySummaryBadge: {
    alignItems: 'flex-end',
  },
  daySummaryLabel: {
    fontSize: 10,
    color: colors.textMuted,
  },
  daySummaryAmount: {
    fontSize: 13,
    fontWeight: '700',
  },
  itemRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.pressed,
    minHeight: 48,
  },
  itemPressed: {
    backgroundColor: colors.pressed,
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  skipped: {
    opacity: 0.5,
  },
  itemDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  itemTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  itemCategory: {
    fontSize: 11,
    color: colors.textMuted,
  },
  itemRight: {
    alignItems: 'flex-end',
  },
  itemAmount: {
    fontSize: 13,
    fontWeight: '700',
  },
  itemPendingText: {
    fontSize: 11,
    color: colors.textMuted,
  },
  launchedBadge: {
    fontSize: 9,
    color: colors.income,
    fontWeight: '600',
    marginTop: 2,
  },
  emptyDayBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 6,
  },
  emptyDayText: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
