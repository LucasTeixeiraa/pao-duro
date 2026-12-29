import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFinancial } from '../../context/FinancialContext';
import { useKeyboardAwareForm } from '../../hooks/useKeyboardAwareForm';
import { useOpenSnapshot } from '../../hooks/useOpenSnapshot';
import { categorySwatchExtras, colors } from '../../theme/colors';
import { SubcategoryRename } from '../../db/repositories/CategoryRepository';
import { Category } from '../../types';
import { formatCentsToBRL } from '../../utils/formatters';
import { normalizeText } from '../../utils/text';
import { AccountChips } from '../wallet/AccountChips';
import { Button, ConcealedMoneyButton, ModalSheet } from '../ui';
import { CategoryIconPicker } from './CategoryIconPicker';
import { SubcategoryEditor } from './SubcategoryEditor';
import { fromCents } from '../../utils/currencyMath';

interface CategoryEditModalProps {
  visible: boolean;
  category: Category | null;
  onClose: () => void;
  /** Pode lançar erro (ex.: nome repetido): o modal mostra a mensagem e continua aberto. */
  onSave: (updatedCategory: Category, renames: SubcategoryRename[]) => void | Promise<void>;
  /** Inativar ou reativar (a confirmação fica com a tela). */
  onToggleActive: (category: Category) => void;
}

const AVAILABLE_COLORS = [
  colors.brand,
  colors.categories.housing,
  colors.couple,
  colors.secondary,
  colors.categories.shopping,
  colors.primary,
  colors.danger,
  colors.accentBlue,
  ...categorySwatchExtras,
];

export const CategoryEditModal: React.FC<CategoryEditModalProps> = ({
  visible,
  category,
  onClose,
  onSave,
  onToggleActive,
}) => {
  const shown = useOpenSnapshot(category, visible);
  if (!shown.value) return null;

  return (
    <CategoryEditForm
      key={shown.seq}
      category={shown.value}
      onClose={onClose}
      onSave={onSave}
      onToggleActive={onToggleActive}
      visible={shown.open}
    />
  );
};

const CategoryEditForm: React.FC<{
  category: Category;
  visible: boolean;
  onClose: () => void;
  onSave: (updated: Category, renames: SubcategoryRename[]) => void | Promise<void>;
  onToggleActive: (category: Category) => void;
}> = ({ category, visible, onClose, onSave, onToggleActive }) => {
  const [name, setName] = useState(category.name);
  const [icon, setIcon] = useState(category.icon);
  const [color, setColor] = useState(category.color);
  // `original` guarda o nome salvo: se mudar, o histórico é renomeado junto ao salvar
  const [subItems, setSubItems] = useState<{ name: string; original?: string }[]>(() =>
    category.subcategories.map((name) => ({ name, original: name }))
  );
  const subcategories = subItems.map((item) => item.name);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingText, setEditingText] = useState('');
  const [saving, setSaving] = useState(false);

  const isDuplicate = (value: string, ignoreIndex?: number) =>
    subItems.some((item, i) => i !== ignoreIndex && normalizeText(item.name) === normalizeText(value));
  const [budgetCents, setBudgetCents] = useState<number>(
    category.budgetLimit ? Math.round(category.budgetLimit * 100) : 0
  );
  const [dragging, setDragging] = useState(false);
  const form = useKeyboardAwareForm();
  const { scrollToFocused } = form;
  // Conta padrão: lançamentos nesta categoria já vêm com ela preenchida
  const { activeAccounts, isPrivacyMode } = useFinancial();
  // Modo Privacidade: o teto atual fica mascarado até o toque (sem tocar, não muda)
  const [budgetRevealed, setBudgetRevealed] = useState(false);
  const budgetHidden = isPrivacyMode && budgetCents > 0 && !budgetRevealed;
  const [accountId, setAccountId] = useState<string | undefined>(category.accountId);

  // Reordenar subcategorias (segurar e arrastar)
  const handleMoveSubcategory = (from: number, to: number) => {
    setSubItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
    setEditingIndex(null);
  };

  // Adicionar subcategoria
  const handleAddSubcategory = (value: string) => {
    if (isDuplicate(value)) {
      Alert.alert('Aviso', 'Esta subcategoria já existe.');
      return false;
    }
    setSubItems((prev) => [...prev, { name: value }]);
    return true;
  };

  // Renomear subcategoria (toque no nome)
  const startRename = (index: number) => {
    setEditingIndex(index);
    setEditingText(subItems[index].name);
  };

  const commitRename = () => {
    if (editingIndex === null) return;
    const trimmed = editingText.trim();
    if (trimmed && !isDuplicate(trimmed, editingIndex)) {
      setSubItems((prev) =>
        prev.map((item, i) => (i === editingIndex ? { ...item, name: trimmed } : item))
      );
    } else if (trimmed) {
      Alert.alert('Aviso', 'Já existe uma subcategoria com esse nome.');
    }
    setEditingIndex(null);
  };

  // Remover subcategoria
  const handleRemoveSubcategory = (index: number) => {
    setSubItems((prev) => prev.filter((_, i) => i !== index));
    if (editingIndex === index) setEditingIndex(null);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Erro', 'O nome da categoria é obrigatório.');
      return;
    }
    const renames: SubcategoryRename[] = subItems
      .filter((item) => item.original && item.original !== item.name)
      .map((item) => ({ from: item.original as string, to: item.name }));

    const updated: Category = {
      ...category,
      name: name.trim(),
      icon,
      color,
      subcategories,
      // A favorita é mantida (o repositório a acompanha numa renomeação e a limpa se for removida)
      favoriteSubcategory: category.favoriteSubcategory,
      budgetLimit: budgetCents > 0 ? fromCents(budgetCents) : undefined,
      accountId,
    };

    setSaving(true);
    try {
      await onSave(updated, renames);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível salvar', err instanceof Error ? err.message : 'Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const isInactive = category.isActive === false;
  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Editar categoria"
      form={form}
      scrollEnabled={!dragging}
      footer={
        <View style={styles.flex}>
          <Button
            label="Salvar alterações"
            icon="checkmark"
            fullWidth
            loading={saving}
            onPress={handleSave}
          />
        </View>
      }
    >
      <View style={styles.fieldBlock}>
        <Text style={styles.fieldLabel}>Nome</Text>
        <TextInput
          style={styles.textInput}
          value={name}
          onChangeText={setName}
          onFocus={scrollToFocused}
          placeholder="Ex.: Mercado"
          placeholderTextColor={colors.textMuted}
          maxLength={40}
        />
      </View>

      <View style={styles.fieldBlock}>
        <View style={styles.labelWithBadge}>
          <Text style={styles.fieldLabel}>Teto mensal</Text>
          <View style={styles.optionalBadge}>
            <Text style={styles.optionalBadgeText}>Opcional</Text>
          </View>
        </View>
        {budgetHidden ? (
          <ConcealedMoneyButton
            label="Teto mensal"
            onReveal={() => setBudgetRevealed(true)}
          />
        ) : (
          <TextInput
            style={styles.textInput}
            value={budgetCents > 0 ? formatCentsToBRL(budgetCents) : ''}
            placeholder="Sem teto"
            placeholderTextColor={colors.textMuted}
            keyboardType="number-pad"
            autoFocus={budgetRevealed}
            onChangeText={(text) => {
              const clean = text.replace(/\D/g, '');
              setBudgetCents(clean ? parseInt(clean, 10) : 0);
            }}
          />
        )}
      </View>

      <View style={styles.fieldBlock}>
        <AccountChips
          label="Conta padrão"
          hint={
            category.classification === 'receita'
              ? 'Receitas desta categoria entram nesta conta, a menos que você escolha outra ao lançar.'
              : 'Despesas desta categoria saem desta conta, a menos que você escolha outra ao lançar.'
          }
          accounts={activeAccounts}
          value={accountId}
          onChange={setAccountId}
          allowNone
        />
      </View>

      <View style={styles.fieldBlock}>
        <Text style={styles.fieldLabel}>
          Subcategorias ({subcategories.length})
        </Text>
        <Text style={styles.fieldHint}>
          Toque no nome para renomear (os lançamentos antigos acompanham).
        </Text>
        <SubcategoryEditor
          items={subItems.map((item) => ({
            key: item.original ?? `nova-${item.name}`,
            label: item.name,
          }))}
          accentColor={color}
          onAdd={handleAddSubcategory}
          onMove={handleMoveSubcategory}
          onRemove={handleRemoveSubcategory}
          onPressItem={startRename}
          onDragActiveChange={setDragging}
          onInputFocus={scrollToFocused}
          renderEditor={(idx) =>
            editingIndex === idx ? (
              <TextInput
                style={styles.renameInput}
                value={editingText}
                onChangeText={setEditingText}
                onSubmitEditing={commitRename}
                onBlur={commitRename}
                onFocus={scrollToFocused}
                autoFocus
                returnKeyType="done"
              />
            ) : null
          }
        />
      </View>
      <View style={styles.fieldBlock}>
        <Text style={styles.fieldLabel}>Ícone</Text>
        <CategoryIconPicker
          classification={category.classification}
          value={icon}
          color={color}
          onChange={setIcon}
        />
      </View>

      <View style={styles.fieldBlock}>
        <Text style={styles.fieldLabel}>Cor</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.colorsRow}
        >
          {AVAILABLE_COLORS.map((c) => {
            const isSel = color === c;
            return (
              <TouchableOpacity
                key={c}
                style={[
                  styles.colorChoice,
                  { backgroundColor: c },
                  isSel && styles.colorChoiceSelected,
                ]}
                onPress={() => setColor(c)}
                hitSlop={COLOR_HIT_SLOP}
                accessibilityRole="button"
                accessibilityLabel={`Cor ${AVAILABLE_COLORS.indexOf(c) + 1}`}
                accessibilityState={{ selected: isSel }}
              >
                {isSel && (
                  <Ionicons name="checkmark" size={16} color={colors.onAccent} />
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <Button
        label={isInactive ? 'Reativar categoria' : 'Inativar categoria'}
        icon={isInactive ? 'eye-outline' : 'eye-off-outline'}
        variant="ghost"
        fullWidth
        onPress={() => {
          onClose();
          onToggleActive(category);
        }}
      />
    </ModalSheet>
  );
};

// 38dp + 5dp de cada lado = 48dp, sem sobrepor o vizinho (gap de 10)
const COLOR_HIT_SLOP = 5;

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  fieldBlock: {
    marginBottom: 20,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  fieldHint: {
    fontSize: 11,
    color: colors.textMuted,
    marginBottom: 10,
  },
  labelWithBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  optionalBadge: {
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionalBadgeText: {
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '600',
  },
  textInput: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.textPrimary,
  },
  colorsRow: {
    flexDirection: 'row',
    gap: 10,
    // Folga para o hitSlop: fora dos limites do pai o toque não chega no Android
    paddingVertical: 5,
    paddingHorizontal: 5,
  },
  colorChoice: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorChoiceSelected: {
    borderWidth: 3,
    borderColor: colors.onAccent,
  },
  renameInput: {
    height: 32,
    fontSize: 13,
    color: colors.textPrimary,
    borderBottomWidth: 1,
    borderBottomColor: colors.primary,
    paddingVertical: 2,
  },
});
