import React, { useState } from 'react';
import {
  Alert,
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Switch } from '../../components/ui';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryClassificationSelector, CategoryColorGrid } from '../../components/categories/CategoryFormPickers';
import { CategoryIconPicker } from '../../components/categories/CategoryIconPicker';
import { SubcategoryEditor } from '../../components/categories/SubcategoryEditor';
import { CATEGORY_PALETTE, getCategoryIcons } from '../../constants/icons';
import { useFinancial } from '../../context/FinancialContext';
import { useKeyboardAwareForm } from '../../hooks/useKeyboardAwareForm';
import { normalizeText } from '../../utils/text';
import { colors, withAlpha } from '../../theme/colors';
import { CategoryClassification } from '../../types';
import { formatCentsToBRL } from '../../utils/formatters';
import { fromCents } from '../../utils/currencyMath';

export default function NewCategoryScreen() {
  // Botão Salvar acima da barra de gestos do Android
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { addCategory } = useFinancial();

  // Form states
  const [classification, setClassification] =
    useState<CategoryClassification>('despesa_variavel');
  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('restaurant');
  const [selectedColor, setSelectedColor] = useState(CATEGORY_PALETTE[0]);

  // Subcategorias (a primeira é a padrão ao lançar)
  const [hasSubcategories, setHasSubcategories] = useState(true);
  const [subcategories, setSubcategories] = useState<string[]>([]);
  const [budgetCents, setBudgetCents] = useState<number>(0);
  const [dragging, setDragging] = useState(false);
  const { containerRef, scrollRef, onScroll, keyboardInsetAnim, scrollToFocused } =
    useKeyboardAwareForm();

  // Os ícones sugeridos mudam com o tipo; mantém o atual se ele existir no novo conjunto
  const changeClassification = (next: CategoryClassification) => {
    setClassification(next);
    const icons = getCategoryIcons(next);
    if (!icons.some((i) => i.name === selectedIcon)) setSelectedIcon(icons[0].name);
  };

  const handleAddSubcategory = (value: string) => {
    if (subcategories.some((s) => normalizeText(s) === normalizeText(value))) {
      Alert.alert('Aviso', 'Esta subcategoria já foi adicionada.');
      return false;
    }
    setSubcategories((prev) => [...prev, value]);
    return true;
  };

  const handleMoveSubcategory = (from: number, to: number) => {
    setSubcategories((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      copy.splice(to, 0, moved);
      return copy;
    });
  };

  const handleRemoveSubcategory = (indexToRemove: number) => {
    setSubcategories((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('Campo Obrigatório', 'Por favor, informe o nome da categoria.');
      return;
    }

    try {
      await addCategory({
        name: trimmedName,
        classification,
        icon: selectedIcon,
        color: selectedColor,
        subcategories: hasSubcategories ? subcategories : [],
        favoriteSubcategory: undefined,
        budgetLimit: budgetCents > 0 ? fromCents(budgetCents) : undefined,
      });
      router.back();
    } catch (err) {
      // Ex.: já existe uma categoria com esse nome (mesmo inativa)
      Alert.alert('Não foi possível criar', err instanceof Error ? err.message : 'Tente novamente.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <Animated.View ref={containerRef} style={[styles.flex, { paddingBottom: keyboardInsetAnim }]}>
        <ScrollView
          ref={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={32}
          scrollEnabled={!dragging}
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Nova Categoria</Text>
              <Text style={styles.subtitle}>
                Organize suas finanças com categorias
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => router.back()}
              activeOpacity={0.7}
              accessibilityLabel="Fechar"
            >
              <Ionicons name="close" size={20} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Classification Selector */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Tipo de Categoria</Text>
            <CategoryClassificationSelector value={classification} onChange={changeClassification} />
          </View>

          {/* Name Input & Live Preview */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Nome</Text>
            <View style={styles.inputWithPreview}>
              <View
                style={[
                  styles.previewBadge,
                  { backgroundColor: withAlpha(selectedColor, 0.13) },
                ]}
              >
                <MaterialIcons
                  name={selectedIcon as keyof typeof MaterialIcons.glyphMap}
                  size={22}
                  color={selectedColor}
                />
              </View>
              <TextInput
                style={styles.nameInput}
                placeholder="Ex: Alimentação, Moradia, Salário..."
                placeholderTextColor={colors.textMuted}
                value={name}
                onChangeText={setName}
                onFocus={scrollToFocused}
                maxLength={40}
              />
            </View>
          </View>

          {/* Teto mensal (Opcional - Bloco B Item 4) */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionLabel}>Teto mensal</Text>
              <Text style={styles.optionalTag}>Opcional</Text>
            </View>
            <TextInput
              style={styles.nameInput}
              placeholder="Ex: R$ 800,00 (Vazio para sem limite)"
              placeholderTextColor={colors.textMuted}
              value={budgetCents > 0 ? formatCentsToBRL(budgetCents) : ''}
              keyboardType="number-pad"
              onFocus={scrollToFocused}
              onChangeText={(text) => {
                const clean = text.replace(/\D/g, '');
                setBudgetCents(clean ? parseInt(clean, 10) : 0);
              }}
            />
          </View>

          {/* Ícones em grade (sem rolagem lateral) */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionLabel}>Ícone</Text>
            </View>

            <CategoryIconPicker
              classification={classification}
              value={selectedIcon}
              color={selectedColor}
              onChange={setSelectedIcon}
            />
          </View>

          {/* Color Picker */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Cor de Identificação</Text>
            <CategoryColorGrid value={selectedColor} onChange={setSelectedColor} />
          </View>

          {/* Subcategories Switch & Management */}
          <View style={styles.section}>
            <View style={styles.switchRow}>
              <View>
                <Text style={styles.switchLabel}>Possui subcategorias?</Text>
                <Text style={styles.switchDescription}>
                  A primeira da lista é a padrão ao lançar
                </Text>
              </View>
              <Switch
                value={hasSubcategories}
                onValueChange={setHasSubcategories}
                trackColor={{ false: colors.surfaceSubtle, true: colors.primary }}
                thumbColor={colors.onAccent}
              />
            </View>

            {hasSubcategories && (
              <View style={styles.subcategoriesBox}>
                <SubcategoryEditor
                  items={subcategories.map((sub) => ({ key: sub, label: sub }))}
                  accentColor={selectedColor}
                  onAdd={handleAddSubcategory}
                  onMove={handleMoveSubcategory}
                  onRemove={handleRemoveSubcategory}
                  onDragActiveChange={setDragging}
                  onInputFocus={scrollToFocused}
                />
              </View>
            )}
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.saveButton, { marginBottom: insets.bottom + 16 }]}
            onPress={handleSave}
            activeOpacity={0.85}
          >
            <Ionicons name="checkmark-sharp" size={20} color={colors.onPrimary} />
            <Text style={styles.saveButtonText}>Salvar Categoria</Text>
          </TouchableOpacity>
        </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    marginTop: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    marginBottom: 20,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  inputWithPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    height: 50,
    gap: 10,
  },
  previewBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameInput: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  switchDescription: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
  subcategoriesBox: {
    marginTop: 10,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 14,
    marginTop: 10,
    marginBottom: 30,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  saveButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  optionalTag: {
    fontSize: 11,
    color: colors.textMuted,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
});
