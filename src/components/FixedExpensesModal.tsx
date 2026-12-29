import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router } from 'expo-router';
import { useFinancial } from '../context/FinancialContext';
import { FixedLaunchRequest } from '../hooks/fixedLaunchStore';
import { colors, withAlpha } from '../theme/colors';
import { layout, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { FixedExpense } from '../types';
import { fromCents, toCents } from '../utils/currencyMath';
import { daysBetween, dueLabel } from '../utils/dueLabel';
import { getTodayDateString } from '../utils/formatters';
import { getDueLabel, getLaunchedFixedDates, getNextPendingDueDate, getRecurrenceLabel } from '../utils/recurrence';
import { CategoryPickerContent } from './categories/CategoryPickerContent';
import { DetectedFixedSection } from './fixed/DetectedFixedSection';
import { FixedExpenseForm } from './fixed/FixedExpenseForm';
import { FixedLaunchForm } from './fixed/FixedLaunchForm';
import { FixedPill } from './launch/FixedLaunchSheet';
import { Button, Card, ConfirmActionModal, EmptyState, ModalSheet, MoneyText } from './ui';

interface FixedExpensesModalProps {
  visible: boolean;
  onClose: () => void;
}

type Step = 'list' | 'form' | 'category' | 'launch';

function durationLabel(fe: FixedExpense): string | null {
  if (fe.durationMode === 'meses') return `${fe.durationMonths ?? 6} meses`;
  if (fe.durationMode === 'data_fim' && fe.endDate) {
    const [year, month] = fe.endDate.split('-');
    return `até ${month}/${year}`;
  }
  return null;
}

/** Ajustes › Despesas fixas: uma linha por fixa e, ao tocar, a edição na mesma folha. */
export const FixedExpensesModal: React.FC<FixedExpensesModalProps> = ({ visible, onClose }) => {
  const { fixedExpenses, categories, transactions, deleteFixedExpense, isPrivacyMode } = useFinancial();
  const [step, setStep] = useState<Step>('list');
  /** Fixa em edição, com o que já foi digitado (só grava ao salvar) */
  const [editing, setEditing] = useState<FixedExpense | null>(null);
  const [toDelete, setToDelete] = useState<FixedExpense | null>(null);
  /** Cobrança que está sendo lançada ou ignorada */
  const [request, setRequest] = useState<FixedLaunchRequest | null>(null);
  const launching = request ? fixedExpenses.find((f) => f.id === request.fixedExpenseId) : undefined;
  const today = getTodayDateString();
  const launched = useMemo(() => getLaunchedFixedDates(transactions), [transactions]);

  // Ativas primeiro, pela ordem de vencimento
  const sorted = useMemo(
    () => [...fixedExpenses].sort((a, b) => Number(b.active) - Number(a.active) || a.dueDay - b.dueDay),
    [fixedExpenses]
  );
  const activeMonthly = useMemo(
    () =>
      fromCents(
        fixedExpenses
          .filter((f) => f.active && f.recurrence === 'mensal')
          .reduce((sum, f) => sum + toCents(f.amount), 0)
      ),
    [fixedExpenses]
  );
  const fixedCategories = useMemo(
    () => categories.filter((c) => c.classification === 'despesa_fixa' || c.id === editing?.categoryId),
    [categories, editing?.categoryId]
  );

  const backToList = () => {
    setStep('list');
    setEditing(null);
    setRequest(null);
  };
  const openLaunch = (fixedExpenseId: string, dueDate: string, skip: boolean) => {
    setRequest({ fixedExpenseId, dueDate, skip });
    setStep('launch');
  };
  const close = () => {
    backToList();
    onClose();
  };
  /** O Lançar tem todos os campos: cadastrar a fixa é lá */
  const addNew = () => {
    close();
    router.navigate({ pathname: '/', params: { initialClassification: 'despesa_fixa', focus: '1', t: String(Date.now()) } });
  };
  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteFixedExpense(toDelete.id);
      setToDelete(null);
      backToList();
    } catch (err) {
      Alert.alert('Não foi possível remover', err instanceof Error ? err.message : 'Tente novamente.');
    }
  };

  const isForm = step === 'form' && editing;
  const isCategory = step === 'category' && editing;
  const isLaunch = step === 'launch' && request && launching;
  return (
    <>
      <ModalSheet
        visible={visible}
        onClose={close}
        onBack={isCategory ? () => setStep('form') : isForm || isLaunch ? backToList : undefined}
        title={isCategory ? 'Categoria' : isForm ? editing.title : isLaunch ? launching.title : 'Despesas fixas'}
        subtitle={isCategory ? editing.title : isForm ? 'Os lançamentos já feitos não mudam' : isLaunch ? 'Conta fixa' : undefined}
        tall={Boolean(isCategory)}
        scrollable={!isCategory}
        contentStyle={isCategory ? styles.picker : undefined}
      >
        {isCategory ? (
          <CategoryPickerContent
            categories={fixedCategories}
            selected={{ categoryId: editing.categoryId, subcategory: editing.subcategory }}
            onSelect={(choice) => {
              const category = categories.find((c) => c.id === choice.categoryId);
              if (category) {
                setEditing({
                  ...editing,
                  categoryId: category.id,
                  categoryName: category.name,
                  categoryIcon: category.icon,
                  categoryColor: category.color,
                  subcategory: choice.subcategory ?? undefined,
                });
              }
              setStep('form');
            }}
          />
        ) : isForm ? (
          <FixedExpenseForm
            key={editing.id}
            expense={editing}
            onDone={backToList}
            onPickCategory={(draft) => {
              setEditing(draft);
              setStep('category');
            }}
            onRequestDelete={setToDelete}
          />
        ) : isLaunch ? (
          <FixedLaunchForm
            key={`${request.fixedExpenseId}:${request.dueDate}`}
            request={request}
            fixedExpense={launching}
            onDone={backToList}
          />
        ) : (
          <View style={styles.list}>
            <DetectedFixedSection />
            {sorted.length > 0 ? (
              <>
                <Text style={styles.total}>
                  Todo mês: <MoneyText value={activeMonthly} privacy={isPrivacyMode} style={styles.totalValue} />
                </Text>
                <Card variant="default" padding="none">
                  {sorted.map((fe, index) => (
                    <FixedRow
                      key={fe.id}
                      expense={fe}
                      isPrivacyMode={isPrivacyMode}
                      divider={index < sorted.length - 1}
                      today={today}
                      nextDue={getNextPendingDueDate(fe, today, launched)}
                      onLaunch={(dueDate, skip) => openLaunch(fe.id, dueDate, skip)}
                      onPress={() => {
                        setEditing(fe);
                        setStep('form');
                      }}
                    />
                  ))}
                </Card>
              </>
            ) : (
              <EmptyState
                icon="calendar-outline"
                title="Nenhuma despesa fixa"
                description="Aluguel, internet, streaming: cadastre uma vez e ela aparece nas próximas contas e na previsão do mês."
              />
            )}
            <Button label="Nova despesa fixa" icon="add" variant="secondary" fullWidth onPress={addNew} />
          </View>
        )}
      </ModalSheet>
      <ConfirmActionModal
        visible={toDelete !== null}
        title="Remover despesa fixa"
        description={toDelete ? `Remover a despesa fixa "${toDelete.title}"?` : ''}
        accountingEffect="Ela deixa de aparecer nas próximas contas. Os lançamentos já feitos continuam no extrato."
        confirmLabel="Remover"
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
};

const FixedRow: React.FC<{
  expense: FixedExpense;
  isPrivacyMode: boolean;
  divider: boolean;
  today: string;
  /** Próxima cobrança a pagar; null = pausada ou encerrada */
  nextDue: string | null;
  onPress: () => void;
  onLaunch: (dueDate: string, skip: boolean) => void;
}> = ({ expense: fe, isPrivacyMode, divider, today, nextDue, onPress, onLaunch }) => {
  const due = nextDue ? dueLabel(daysBetween(today, nextDue), nextDue) : null;
  const details = [
    fe.active ? null : 'Pausada',
    getDueLabel(fe),
    // "Todo dia 10" já diz que é mensal
    fe.recurrence === 'mensal' ? null : getRecurrenceLabel(fe),
    durationLabel(fe),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={[divider && styles.divider, !fe.active && styles.paused]}>
      <TouchableOpacity
        style={styles.row}
        onPress={onPress}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Editar ${fe.title}, ${details}`}
      >
        <View style={[styles.icon, { backgroundColor: withAlpha(fe.categoryColor || colors.primary, 0.15) }]}>
          <MaterialIcons
            name={(fe.categoryIcon as keyof typeof MaterialIcons.glyphMap) || 'home'}
            size={layout.iconMd}
            color={fe.categoryColor}
          />
        </View>
        <View style={styles.flex}>
          <Text style={styles.title} numberOfLines={1}>
            {fe.title}
          </Text>
          <Text style={styles.details} numberOfLines={1}>
            {details}
          </Text>
        </View>
        <MoneyText value={fe.amount} privacy={isPrivacyMode} style={styles.amount} />
      </TouchableOpacity>
      {nextDue && due ? (
        <View style={styles.next}>
          <Text style={[styles.nextText, { color: due.color }]} numberOfLines={1}>
            {due.text}
          </Text>
          <FixedPill quiet label="Ignorar" accessibilityLabel={`Ignorar ${fe.title}, ${due.text}`} onPress={() => onLaunch(nextDue, true)} />
          <FixedPill label="Lançar agora" accessibilityLabel={`Lançar ${fe.title}, ${due.text}`} onPress={() => onLaunch(nextDue, false)} />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  picker: { paddingHorizontal: spacing[8], paddingTop: spacing[6], paddingBottom: 0 },
  list: { gap: spacing[5], paddingBottom: spacing[6] },
  total: { ...typography.text.caption, color: colors.textSecondary },
  totalValue: { ...typography.monetary.body, color: colors.textPrimary },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    minHeight: layout.rowMinHeight,
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing[5],
  },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  paused: { opacity: 0.55 },
  // Alinhada com o nome, depois do ícone
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingLeft: layout.cardPadding + 38 + spacing[6],
    paddingRight: layout.cardPadding,
    paddingBottom: spacing[3],
    marginTop: -spacing[3],
  },
  nextText: { flex: 1, ...typography.text.caption },
  icon: { width: 38, height: 38, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  details: { ...typography.text.caption, color: colors.textSecondary },
  amount: { ...typography.monetary.body, color: colors.textPrimary },
});
