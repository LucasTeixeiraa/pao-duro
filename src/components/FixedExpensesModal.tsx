import React, { useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { DetectedFixedSection } from './fixed/DetectedFixedSection';
import { ProvisionToggle } from './fixed/ProvisionToggle';
import { useFinancial } from '../context/FinancialContext';
import { ConcealedMoneyButton, ConfirmActionModal, MoneyText } from './ui';
import { colors, withAlpha } from '../theme/colors';
import { DurationMode, FixedExpense, RecurrenceType } from '../types';
import { formatCentsToBRL } from '../utils/formatters';
import { runWithPressLock } from '../utils/pressLock';
import { getDueLabel, getRecurrenceLabel } from '../utils/recurrence';
import { RecurrencePicker } from './launch/RecurrencePicker';
import { fromCents } from '../utils/currencyMath';

interface FixedExpensesModalProps {
  visible: boolean;
  onClose: () => void;
}

export const FixedExpensesModal: React.FC<FixedExpensesModalProps> = ({
  visible,
  onClose,
}) => {
  const {
    fixedExpenses,
    updateFixedExpense,
    deleteFixedExpense,
    toggleFixedExpenseActive,
    isPrivacyMode,
  } = useFinancial();

  const [editingExpense, setEditingExpense] = useState<FixedExpense | null>(
    null
  );
  const [editAmountCents, setEditAmountCents] = useState<number>(0);
  const [toDelete, setToDelete] = useState<{ id: string; title: string } | null>(null);
  const [editDueDay, setEditDueDay] = useState<number>(1);
  const [editRecurrence, setEditRecurrence] = useState<RecurrenceType>('mensal');
  const [editCustomInterval, setEditCustomInterval] = useState<number | undefined>(undefined);
  const [editDurationMode, setEditDurationMode] =
    useState<DurationMode>('indeterminada');
  const [editDurationMonths, setEditDurationMonths] = useState<number>(6);
  // Modo Privacidade: o valor atual fica mascarado até o toque
  const [amountRevealed, setAmountRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);

  const startEdit = (expense: FixedExpense) => {
    setEditingExpense(expense);
    setAmountRevealed(false);
    setEditAmountCents(Math.round(expense.amount * 100));
    setEditDueDay(expense.dueDay);
    setEditRecurrence(expense.recurrence);
    setEditCustomInterval(expense.customIntervalMonths);
    setEditDurationMode(expense.durationMode);
    setEditDurationMonths(expense.durationMonths || 6);
  };

  const saveEdit = async () => {
    if (!editingExpense || editAmountCents <= 0) return;

    const updated: FixedExpense = {
      ...editingExpense,
      amount: fromCents(editAmountCents),
      dueDay: editDueDay,
      recurrence: editRecurrence,
      customIntervalMonths: editRecurrence === 'personalizada' ? editCustomInterval : undefined,
      durationMode: editDurationMode,
      durationMonths:
        editDurationMode === 'meses' ? editDurationMonths : undefined,
    };

    setSaving(true);
    try {
      await updateFixedExpense(updated);
      setEditingExpense(null);
    } catch (err) {
      Alert.alert('Não foi possível salvar', err instanceof Error ? err.message : 'Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  /** Trava síncrona: dois toques no mesmo frame não gravam duas vezes. */
  const handleSaveEdit = () => {
    void runWithPressLock(saveLock, saveEdit);
  };
  const canSave = editAmountCents > 0 && !saving;

  const handleDelete = (id: string, title: string) => {
    setToDelete({ id, title });
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteFixedExpense(toDelete.id);
      setToDelete(null);
    } catch (err) {
      Alert.alert('Não foi possível remover', err instanceof Error ? err.message : 'Tente novamente.');
    }
  };

  const getDurationLabel = (expense: FixedExpense) => {
    switch (expense.durationMode) {
      case 'indeterminada':
        return 'Contínua (até cancelar)';
      case 'meses':
        return `${expense.durationMonths || 6} meses`;
      case 'data_fim':
        return `Até ${expense.endDate || 'data limite'}`;
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Despesas Fixas & Assinaturas</Text>
              <Text style={styles.subtitle}>
                Controle recorrência, vencimento e duração
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={styles.contentScroll}
            showsVerticalScrollIndicator={false}
          >
            {editingExpense ? (
              /* MODO EDIÇÃO */
              <View style={styles.editContainer}>
                <Text style={styles.editTitle}>
                  Editar: {editingExpense.title}
                </Text>

                {/* Valor */}
                <Text style={styles.fieldLabel}>Valor da Despesa</Text>
                {isPrivacyMode && !amountRevealed ? (
                  <ConcealedMoneyButton
                    label="Valor da Despesa"
                    onReveal={() => setAmountRevealed(true)}
                  />
                ) : (
                  <TextInput
                    style={styles.textInput}
                    value={formatCentsToBRL(editAmountCents)}
                    keyboardType="number-pad"
                    autoFocus={amountRevealed}
                    accessibilityLabel="Valor da Despesa"
                    onChangeText={(text) => {
                      const clean = text.replace(/\D/g, '');
                      setEditAmountCents(clean ? parseInt(clean, 10) : 0);
                    }}
                  />
                )}

                {/* Dia do Vencimento */}
                <Text style={styles.fieldLabel}>
                  Dia do Vencimento / Cobrança
                </Text>
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.daysScroll}
                >
                  {Array.from({ length: 31 }).map((_, i) => {
                    const day = i + 1;
                    const isSel = editDueDay === day;
                    return (
                      <TouchableOpacity
                        key={`day-${day}`}
                        style={[
                          styles.dayPill,
                          isSel && styles.dayPillSelected,
                        ]}
                        onPress={() => setEditDueDay(day)}
                      >
                        <Text
                          style={[
                            styles.dayPillText,
                            isSel && styles.dayPillTextSelected,
                          ]}
                        >
                          Dia {day}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* Recorrência */}
                <Text style={styles.fieldLabel}>Recorrência</Text>
                <RecurrencePicker
                  value={{ recurrence: editRecurrence, customIntervalMonths: editCustomInterval }}
                  onChange={(v) => {
                    setEditRecurrence(v.recurrence);
                    setEditCustomInterval(v.customIntervalMonths);
                  }}
                  color={colors.primary}
                />

                {/* Duração */}
                <Text style={styles.fieldLabel}>Duração da Cobrança</Text>
                <View style={styles.chipsRow}>
                  {(
                    [
                      {
                        key: 'indeterminada',
                        label: 'Até que eu encerre',
                      },
                      { key: 'meses', label: 'Prazo Definido (Meses)' },
                    ] as const
                  ).map((dur) => {
                    const isSel = editDurationMode === dur.key;
                    return (
                      <TouchableOpacity
                        key={dur.key}
                        style={[
                          styles.choiceChip,
                          isSel && styles.choiceChipSelected,
                        ]}
                        onPress={() => setEditDurationMode(dur.key)}
                      >
                        <Text
                          style={[
                            styles.choiceChipText,
                            isSel && styles.choiceChipTextSelected,
                          ]}
                        >
                          {dur.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {editDurationMode === 'meses' && (
                  <View style={styles.monthsPickerRow}>
                    <Text style={styles.subLabel}>Número de Meses:</Text>
                    {[3, 6, 12, 24, 36].map((m) => {
                      const isSel = editDurationMonths === m;
                      return (
                        <TouchableOpacity
                          key={`m-${m}`}
                          style={[
                            styles.monthChoicePill,
                            isSel && styles.monthChoicePillSelected,
                          ]}
                          onPress={() => setEditDurationMonths(m)}
                        >
                          <Text
                            style={[
                              styles.monthChoicePillText,
                              isSel && styles.monthChoicePillTextSelected,
                            ]}
                          >
                            {m}m
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                {/* Ações da Edição */}
                <View style={styles.editActionsRow}>
                  <TouchableOpacity
                    style={styles.cancelEditBtn}
                    onPress={() => setEditingExpense(null)}
                  >
                    <Text style={styles.cancelEditBtnText}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.saveEditBtn, !canSave && styles.saveEditBtnDisabled]}
                    onPress={handleSaveEdit}
                    disabled={!canSave}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !canSave }}
                  >
                    <Text style={styles.saveEditBtnText}>{saving ? 'Salvando…' : 'Salvar'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : fixedExpenses.length > 0 ? (
              /* LISTAGEM DE DESPESAS FIXAS */
              <View style={styles.list}>
                <DetectedFixedSection />
                {fixedExpenses.map((fe) => {
                  return (
                    <View
                      key={fe.id}
                      style={[
                        styles.expenseCard,
                        !fe.active && styles.expenseCardPaused,
                      ]}
                    >
                      <View style={styles.cardTop}>
                        <View style={styles.cardLeft}>
                          <View
                            style={[
                              styles.iconBox,
                              { backgroundColor: `${fe.categoryColor}25` },
                            ]}
                          >
                            <MaterialIcons
                              name={
                                (fe.categoryIcon as keyof typeof MaterialIcons.glyphMap) ||
                                'home'
                              }
                              size={22}
                              color={fe.categoryColor}
                            />
                          </View>
                          <View style={styles.cardTitles}>
                            <Text style={styles.cardTitle}>{fe.title}</Text>
                            <Text style={styles.cardCategory}>
                              {fe.categoryName}
                              {fe.subcategory ? ` • ${fe.subcategory}` : ''}
                            </Text>
                          </View>
                        </View>

                        <MoneyText value={fe.amount} privacy={isPrivacyMode} style={styles.cardAmount} />
                      </View>

                      {/* Metadados: Dia, Recorrência e Duração */}
                      <View style={styles.metaRow}>
                        <View style={styles.metaBadge}>
                          <Ionicons
                            name="calendar-outline"
                            size={12}
                            color={colors.primaryLight}
                          />
                          <Text style={styles.metaBadgeText}>
                            {getDueLabel(fe)}
                          </Text>
                        </View>

                        <View style={styles.metaBadge}>
                          <Ionicons
                            name="repeat-outline"
                            size={12}
                            color={colors.accentYellow}
                          />
                          <Text style={styles.metaBadgeText}>
                            {getRecurrenceLabel(fe)}
                          </Text>
                        </View>

                        <View style={styles.metaBadge}>
                          <Ionicons
                            name="time-outline"
                            size={12}
                            color={colors.accentBlue}
                          />
                          <Text style={styles.metaBadgeText}>
                            {getDurationLabel(fe)}
                          </Text>
                        </View>
                      </View>

                      {/* Fixa anual: juntar aos poucos numa caixinha */}
                      <ProvisionToggle fixedExpense={fe} />

                      {/* Rodapé do Card: Ativar/Pausar, Editar e Excluir */}
                      <View style={styles.cardFooter}>
                        <View style={styles.activeToggleRow}>
                          <Switch
                            value={fe.active}
                            onValueChange={() => toggleFixedExpenseActive(fe.id)}
                            trackColor={{
                              false: colors.surfaceSubtle,
                              true: colors.primary,
                            }}
                            thumbColor={colors.onAccent}
                          />
                          <Text
                            style={[
                              styles.activeStatusText,
                              !fe.active && { color: colors.textMuted },
                            ]}
                          >
                            {fe.active ? 'Ativa' : 'Pausada'}
                          </Text>
                        </View>

                        <View style={styles.cardButtons}>
                          <TouchableOpacity
                            style={styles.actionBtn}
                            onPress={() => startEdit(fe)}
                            hitSlop={8}
                          >
                            <Ionicons
                              name="pencil-outline"
                              size={16}
                              color={colors.textSecondary}
                            />
                            <Text style={styles.actionBtnText}>Editar</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.actionDeleteBtn}
                            onPress={() => handleDelete(fe.id, fe.title)}
                            hitSlop={8}
                          >
                            <Ionicons
                              name="trash-outline"
                              size={16}
                              color={colors.accentRed}
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyBox}>
                <Ionicons
                  name="calendar-outline"
                  size={48}
                  color={colors.textMuted}
                />
                <Text style={styles.emptyTitle}>
                  Nenhuma despesa fixa cadastrada
                </Text>
                <Text style={styles.emptySubtitle}>
                  Ao lançar um gasto na aba &quot;Despesas Fixas&quot;, ele aparecerá aqui
                  automaticamente para acompanhamento.
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
      <ConfirmActionModal
        visible={Boolean(toDelete)}
        title="Remover despesa fixa"
        description={toDelete ? `Remover a despesa fixa "${toDelete.title}"?` : ''}
        accountingEffect="Ela deixa de aparecer nas próximas contas. Os lançamentos já feitos continuam no extrato."
        confirmLabel="Remover"
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: '90%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentScroll: {
    padding: 20,
  },
  list: {
    gap: 12,
  },
  expenseCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  expenseCardPaused: {
    opacity: 0.6,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitles: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  cardCategory: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 1,
  },
  cardAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metaBadgeText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  activeToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  activeStatusText: {
    fontSize: 12,
    color: colors.income,
    fontWeight: '600',
  },
  cardButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionBtnText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  actionDeleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: withAlpha(colors.danger, 0.1),
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  editContainer: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  editTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  textInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 14,
  },
  daysScroll: {
    flexDirection: 'row',
    gap: 6,
    paddingBottom: 14,
  },
  dayPill: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dayPillSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dayPillText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  dayPillTextSelected: {
    color: colors.onAccent,
    fontWeight: '700',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  choiceChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  choiceChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  choiceChipText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  choiceChipTextSelected: {
    color: colors.onAccent,
    fontWeight: '700',
  },
  monthsPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  subLabel: {
    fontSize: 12,
    color: colors.textMuted,
  },
  monthChoicePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  monthChoicePillSelected: {
    backgroundColor: colors.primary,
  },
  monthChoicePillText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  monthChoicePillTextSelected: {
    color: colors.onAccent,
    fontWeight: '700',
  },
  editActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  cancelEditBtn: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelEditBtnText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  saveEditBtn: {
    flex: 1,
    backgroundColor: colors.income,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveEditBtnDisabled: {
    opacity: 0.45,
  },
  saveEditBtnText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
});
