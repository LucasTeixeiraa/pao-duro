import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { houseCategoryKey } from '../../domain/household';
import { HouseBudgetController } from '../../hooks/useHouseBudget';
import { spacing } from '../../theme/spacing';
import { Category } from '../../types';
import { isExpenseClassification } from '../../utils/classification';
import { fromCents, toCents } from '../../utils/currencyMath';
import { OptionPickerContent } from '../OptionPickerModal';
import { Button, ModalSheet, MoneyField } from '../ui';
import { errorMessage, sheetStyles } from '../wallet/sheetStyles';

/** O que a folha edita: o total, uma categoria com teto, ou uma categoria nova (a escolher). */
export type HouseBudgetTarget = { kind: 'total' } | { kind: 'category'; key: string } | { kind: 'new' };

interface HouseBudgetSheetProps {
  visible: boolean;
  target: HouseBudgetTarget | null;
  controller: HouseBudgetController;
  onClose: () => void;
}

export const HouseBudgetSheet: React.FC<HouseBudgetSheetProps> = ({ visible, target, controller, onClose }) => {
  const { categories, isPrivacyMode } = useFinancial();
  const { status, save, remove } = controller;
  const [picked, setPicked] = useState<Category | null>(null);
  const current =
    target?.kind === 'total'
      ? status.total
      : target?.kind === 'category'
        ? status.categories.find((c) => c.key === target.key) ?? null
        : null;
  const currentCents = toCents(current?.amount ?? 0);
  const [cents, setCents] = useState(currentCents);
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);

  const options = useMemo(() => {
    const taken = new Set(status.categories.map((c) => c.key));
    return categories
      .filter((c) => isExpenseClassification(c.classification) && !taken.has(houseCategoryKey(c.name)))
      .map((c) => ({ value: c.id, label: c.name, icon: c.icon, iconFamily: 'material' as const, color: c.color }));
  }, [categories, status.categories]);

  const run = async (kind: 'save' | 'remove', action: () => Promise<void>) => {
    setBusy(kind);
    try {
      await action();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível salvar o orçamento', errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (target?.kind === 'new' && !picked) {
    return (
      <ModalSheet
        visible={visible}
        onClose={onClose}
        title="Teto por categoria"
        subtitle="Escolha a categoria"
        tall
        scrollable={false}
        contentStyle={styles.picker}
      >
        <OptionPickerContent
          options={options}
          searchPlaceholder="Buscar categoria"
          emptyMessage="Todas as categorias já têm teto."
          onSelect={(opt) => setPicked(categories.find((c) => c.id === opt.value) ?? null)}
          hideSelectionIndicator
        />
      </ModalSheet>
    );
  }

  const isTotal = target?.kind === 'total';
  const name = isTotal ? 'Total da casa' : (picked?.name ?? current?.name ?? '');
  const submit = () =>
    run('save', () =>
      save(
        isTotal
          ? { amount: fromCents(cents) }
          : {
              amount: fromCents(cents),
              categoryName: name,
              icon: picked?.icon ?? current?.icon ?? 'category',
              color: picked?.color ?? current?.color ?? '',
            }
      )
    );

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      onBack={picked ? () => setPicked(null) : undefined}
      title={isTotal ? 'Orçamento da casa' : 'Teto da casa'}
      subtitle={isTotal ? 'Quanto a casa pode gastar por mês' : name}
    >
      <View style={sheetStyles.form}>
        <MoneyField
          label="Valor por mês"
          hint="Vale para os dois celulares depois de sincronizar e repete todo mês."
          cents={cents}
          onChangeCents={setCents}
          concealed={isPrivacyMode}
          autoFocus={!isPrivacyMode}
        />
        <Button
          label="Salvar"
          icon="checkmark"
          size="lg"
          fullWidth
          loading={busy === 'save'}
          disabled={cents <= 0 || cents === currentCents || busy !== null}
          onPress={submit}
        />
        {current ? (
          <Button
            label={isTotal ? 'Tirar o orçamento' : 'Tirar este teto'}
            variant="ghostDanger"
            fullWidth
            loading={busy === 'remove'}
            disabled={busy !== null}
            onPress={() => run('remove', () => remove(current.key))}
          />
        ) : null}
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  picker: { paddingHorizontal: spacing[8], paddingTop: spacing[6], paddingBottom: 0 },
});
