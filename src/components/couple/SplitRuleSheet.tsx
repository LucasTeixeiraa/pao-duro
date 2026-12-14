import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import type { SplitRuleInput } from '../../db/repositories';
import type { CoupleSplitRule, SplitRuleMode } from '../../domain/splitRules';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { isExpenseClassification } from '../../utils/classification';
import { formatPercentage } from '../../utils/formatters';
import { OptionPickerContent, PickerOption } from '../OptionPickerModal';
import { Button, FieldRow, ModalSheet, SegmentedControl, TextField } from '../ui';
import { errorMessage, sheetStyles } from '../wallet/sheetStyles';

interface SplitRuleSheetProps {
  visible: boolean;
  /** Regra em edição; ausente = nova regra */
  rule?: CoupleSplitRule;
  onClose: () => void;
}

type Step = 'form' | 'category' | 'subcategory';

const WHOLE_CATEGORY = '';

const MODE_OPTIONS = [
  { key: 'proportional', label: 'Proporcional' },
  { key: 'fixed', label: 'Percentual fixo' },
] as const;

/** Aceita "33,5" ou "33.5"; devolve null se não for um percentual válido. */
const parsePct = (text: string): number | null => {
  const value = Number(text.replace(',', '.').trim());
  if (!text.trim() || !Number.isFinite(value) || value < 0 || value > 100) return null;
  return Math.round(value * 100) / 100;
};

/** Criar ou editar uma regra "sempre do casal" de categoria/subcategoria. */
export const SplitRuleSheet: React.FC<SplitRuleSheetProps> = ({ visible, rule, onClose }) => {
  const { categories, splitRules, saveSplitRule } = useFinancial();
  const [step, setStep] = useState<Step>('form');
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? '');
  const [subcategory, setSubcategory] = useState(rule?.subcategory ?? WHOLE_CATEGORY);
  const [mode, setMode] = useState<SplitRuleMode>(rule?.mode ?? 'proportional');
  const [pctText, setPctText] = useState(rule?.myPct != null ? String(rule.myPct).replace('.', ',') : '50');
  const [saving, setSaving] = useState(false);

  const expenseCategories = useMemo(
    () => categories.filter((c) => isExpenseClassification(c.classification)),
    [categories]
  );
  const category = expenseCategories.find((c) => c.id === categoryId);

  const categoryOptions: PickerOption[] = useMemo(
    () =>
      expenseCategories.map((c) => ({
        value: c.id,
        label: c.name,
        icon: c.icon,
        iconFamily: 'material',
        color: c.color,
      })),
    [expenseCategories]
  );
  const subcategoryOptions: PickerOption[] = useMemo(
    () => [
      { value: WHOLE_CATEGORY, label: 'Categoria inteira', subtitle: 'Vale para todas as subcategorias' },
      ...(category?.subcategories ?? []).map((s) => ({ value: s, label: s })),
    ],
    [category]
  );

  const pct = mode === 'fixed' ? parsePct(pctText) : null;
  // Outra regra no mesmo escopo será substituída ao salvar (uma por escopo)
  const replaces = splitRules.some(
    (r) => r.id !== rule?.id && r.categoryId === categoryId && r.subcategory === subcategory
  );
  const canSave = !!category && (mode === 'proportional' || pct !== null);

  const handleSave = async () => {
    if (!canSave) return;
    const input: SplitRuleInput = { categoryId, subcategory, mode, myPct: pct };
    setSaving(true);
    try {
      await saveSplitRule(input);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível salvar a regra', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (step !== 'form') {
    const isCategory = step === 'category';
    return (
      <ModalSheet
        visible={visible}
        onClose={() => setStep('form')}
        title={isCategory ? 'Categoria' : 'Subcategoria'}
        subtitle={isCategory ? 'Só categorias de despesa' : category?.name}
      >
        <OptionPickerContent
          options={isCategory ? categoryOptions : subcategoryOptions}
          selectedValue={isCategory ? categoryId : subcategory}
          searchPlaceholder={isCategory ? 'Buscar categoria' : 'Buscar subcategoria'}
          onSelect={(opt) => {
            if (isCategory) {
              if (opt.value !== categoryId) setSubcategory(WHOLE_CATEGORY);
              setCategoryId(opt.value);
            } else {
              setSubcategory(opt.value);
            }
            setStep('form');
          }}
        />
      </ModalSheet>
    );
  }

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={rule ? 'Editar regra' : 'Nova regra'}
      subtitle="Despesas novas nesta categoria já abrem divididas no Lançar"
    >
      <View style={sheetStyles.form}>
        <View>
          <FieldRow
            label="Categoria"
            value={category?.name}
            placeholder="Escolher categoria"
            icon={category?.icon}
            iconFamily="material"
            color={category?.color}
            onPress={() => setStep('category')}
            divider
          />
          <FieldRow
            label="Subcategoria"
            value={subcategory || 'Categoria inteira'}
            onPress={category ? () => setStep('subcategory') : undefined}
          />
        </View>

        <SegmentedControl
          options={MODE_OPTIONS}
          value={mode}
          onChange={setMode}
          accessibilityLabel="Como dividir"
        />

        {mode === 'fixed' ? (
          <TextField
            label="Minha parte (%)"
            hint={
              pct !== null
                ? `A outra pessoa fica com ${formatPercentage(100 - pct, 2)}`
                : 'Digite um valor de 0 a 100'
            }
            value={pctText}
            onChangeText={setPctText}
            keyboardType="decimal-pad"
            maxLength={6}
          />
        ) : (
          <Text style={styles.hint}>
            Segue a proporção das rendas do mês, a mesma do card Rateio do mês.
          </Text>
        )}

        {replaces ? (
          <Text style={styles.warning}>Já existe uma regra para esta escolha; ela será substituída.</Text>
        ) : null}

        <Button
          label="Salvar regra"
          icon="checkmark"
          size="lg"
          fullWidth
          disabled={!canSave}
          loading={saving}
          onPress={() => void handleSave()}
        />
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  hint: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  warning: {
    ...typography.text.caption,
    color: colors.warning,
  },
});
