import React, { useState } from 'react';
import {
  Alert,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFinancial } from '../../context/FinancialContext';
import { useKeyboardAwareForm } from '../../hooks/useKeyboardAwareForm';
import { categorySwatchExtras, colors } from '../../theme/colors';
import { SubcategoryRename } from '../../db/repositories/CategoryRepository';
import { Category } from '../../types';
import { formatCentsToBRL } from '../../utils/formatters';
import { normalizeText } from '../../utils/text';
import { AccountChips } from '../wallet/AccountChips';
import { ConcealedMoneyButton } from '../ui';
import { CategoryIconPicker } from './CategoryIconPicker';
import { SubcategoryEditor } from './SubcategoryEditor';
import { fromCents } from '../../utils/currencyMath';

interface CategoryEditModalProps {
  visible: boolean;
  category: Category | null;
  onClose: () => void;
  /** Pode lançar erro (ex.: nome repetido): o modal mostra a mensagem e continua aberto. */
  onSave: (updatedCategory: Category, renames: SubcategoryRename[]) => void | Promise<void>;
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
}) => {
  if (!category) return null;

  return (
    <CategoryEditForm
      key={category.id}
      category={category}
      onClose={onClose}
      onSave={onSave}
      visible={visible}
    />
  );
};

const CategoryEditForm: React.FC<{
  category: Category;
  visible: boolean;
  onClose: () => void;
  onSave: (updated: Category, renames: SubcategoryRename[]) => void | Promise<void>;
}> = ({ category, visible, onClose, onSave }) => {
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
  const { containerRef, scrollRef, onScroll, keyboardInsetAnim, scrollToFocused } =
    useKeyboardAwareForm();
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

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      {/* Modal do RN abre outra janela: precisa da raiz de gestos para o arrastar */}
      <GestureHandlerRootView style={styles.flex}>
        <Animated.View ref={containerRef} style={[styles.flex, { paddingBottom: keyboardInsetAnim }]}>
          <View style={styles.backdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
            <View style={styles.modalCard}>
              {/* Header */}
              <View style={styles.header}>
                <View>
                  <Text style={styles.title}>Editar Categoria</Text>
                  <Text style={styles.subtitle}>
                    Modifique dados, ícone e ordem das subcategorias
                  </Text>
                </View>
                <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={8}>
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <ScrollView
                ref={scrollRef}
                onScroll={onScroll}
                scrollEventThrottle={32}
                scrollEnabled={!dragging}
                style={styles.formScroll}
                contentContainerStyle={styles.formContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {/* Nome da Categoria */}
                <View style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>Nome da Categoria</Text>
                  <TextInput
                    style={styles.textInput}
                    value={name}
                    onChangeText={setName}
                    onFocus={scrollToFocused}
                    placeholder="Ex: Mercado & Alimentação"
                    placeholderTextColor={colors.textMuted}
                    maxLength={40}
                  />
                </View>

                {/* Teto de Gastos Mensal (Opcional - Bloco B Item 4) */}
                <View style={styles.fieldBlock}>
                  <View style={styles.labelWithBadge}>
                    <Text style={styles.fieldLabel}>Teto de Gastos Mensal</Text>
                    <View style={styles.optionalBadge}>
                      <Text style={styles.optionalBadgeText}>Opcional</Text>
                    </View>
                  </View>
                  {budgetHidden ? (
                    <ConcealedMoneyButton
                      label="Teto de Gastos Mensal"
                      onReveal={() => setBudgetRevealed(true)}
                    />
                  ) : (
                    <TextInput
                      style={styles.textInput}
                      value={budgetCents > 0 ? formatCentsToBRL(budgetCents) : ''}
                      placeholder="Ex: R$ 800,00 (Deixe vazio para sem teto)"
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

                {/* Conta padrão da categoria */}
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

                {/* Ícone */}
                <View style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>Ícone</Text>
                  <CategoryIconPicker
                    classification={category.classification}
                    value={icon}
                    color={color}
                    onChange={setIcon}
                  />
                </View>

                {/* Cor Temática */}
                <View style={styles.fieldBlock}>
                  <Text style={styles.fieldLabel}>Cor da Categoria</Text>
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

                {/* Subcategorias: Ordenação & Favorita */}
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
              </ScrollView>

              {/* Footer Save Button */}
              <View style={styles.footer}>
                <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                  <Text style={styles.cancelBtnText}>Cancelar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                  onPress={() => void handleSave()}
                  disabled={saving}
                >
                  <Ionicons name="save-outline" size={18} color={colors.onAccent} />
                  <Text style={styles.saveBtnText}>{saving ? 'Salvando…' : 'Salvar Alterações'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
};

// 38dp + 5dp de cada lado = 48dp, sem sobrepor o vizinho (gap de 10)
const COLOR_HIT_SLOP = 5;

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  modalCard: {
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
  formScroll: {
    flexGrow: 0,
  },
  formContent: {
    padding: 20,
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
  favStarBtn: {
    padding: 4,
  },
  renameInput: {
    height: 32,
    fontSize: 13,
    color: colors.textPrimary,
    borderBottomWidth: 1,
    borderBottomColor: colors.primary,
    paddingVertical: 2,
  },
  footer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  saveBtn: {
    flex: 2,
    flexDirection: 'row',
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveBtnText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
});
