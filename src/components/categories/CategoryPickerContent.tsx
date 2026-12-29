import React, { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { CategoryChoice, searchChoices } from '../../domain/categories/categoryChoices';
import { useFrequentCategories } from '../../hooks/useFrequentCategories';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Category } from '../../types';
import { Chip } from '../ui/Chip';

interface CategoryPickerContentProps {
  /** Só as que cabem no lançamento (despesa ou receita), na ordem do usuário */
  categories: Category[];
  selected?: { categoryId?: string | null; subcategory?: string | null };
  onSelect: (choice: CategoryChoice) => void;
  /** Oferece a categoria sem subcategoria (padrão: sim) */
  allowWhole?: boolean;
}

/**
 * Escolha de categoria e subcategoria num passo só: mais usadas no topo, busca sem
 * acento e subcategorias abertas no lugar. Use dentro de um `ModalSheet` com `tall`
 * e `scrollable={false}`.
 */
export const CategoryPickerContent: React.FC<CategoryPickerContentProps> = ({
  categories,
  selected,
  onSelect,
  allowWhole = true,
}) => {
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(selected?.categoryId ?? null);
  const frequent = useFrequentCategories(categories, true);
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const results = useMemo(
    () =>
      searchChoices(categories, query).filter(
        (r) => allowWhole || r.subcategory !== null || byId.get(r.categoryId)?.subcategories.length === 0
      ),
    [categories, query, allowWhole, byId]
  );
  const isSearching = query.trim().length > 0;
  const isSelected = (choice: CategoryChoice) =>
    choice.categoryId === selected?.categoryId && choice.subcategory === (selected?.subcategory ?? null);

  const renderResult = ({ item }: { item: CategoryChoice }) => {
    const category = byId.get(item.categoryId);
    if (!category) return null;
    return (
      <Row
        category={category}
        label={item.subcategory ?? category.name}
        caption={item.subcategory ? category.name : undefined}
        selected={isSelected(item)}
        onPress={() => onSelect(item)}
      />
    );
  };

  const renderCategory = ({ item: category }: { item: Category }) => {
    const hasSubs = category.subcategories.length > 0;
    const open = openId === category.id && hasSubs;
    return (
      <View>
        <Row
          category={category}
          label={category.name}
          caption={
            selected?.categoryId === category.id && selected.subcategory ? `Atual: ${selected.subcategory}` : undefined
          }
          selected={selected?.categoryId === category.id}
          expanded={hasSubs ? open : undefined}
          onPress={() =>
            hasSubs ? setOpenId(open ? null : category.id) : onSelect({ categoryId: category.id, subcategory: null })
          }
        />
        {open ? (
          <View style={styles.subs}>
            {[...(allowWhole ? [null] : []), ...category.subcategories].map((subcategory) => (
              <Chip
                key={subcategory ?? ''}
                label={subcategory ?? 'Sem subcategoria'}
                color={category.color}
                selected={isSelected({ categoryId: category.id, subcategory })}
                onPress={() => onSelect({ categoryId: category.id, subcategory })}
                style={styles.chip}
              />
            ))}
          </View>
        ) : null}
      </View>
    );
  };

  const header =
    frequent.length > 0 ? (
      <View style={styles.header}>
        <Text style={styles.sectionTitle}>Mais usadas</Text>
        <View style={styles.chips}>
          {frequent.map((choice) => {
            const category = byId.get(choice.categoryId);
            if (!category) return null;
            return (
              <Chip
                key={`${choice.categoryId}|${choice.subcategory ?? ''}`}
                label={choice.subcategory ?? category.name}
                color={category.color}
                dot
                selected={isSelected(choice)}
                onPress={() => onSelect(choice)}
                style={styles.chip}
              />
            );
          })}
        </View>
        <Text style={styles.sectionTitle}>Todas</Text>
      </View>
    ) : undefined;

  return (
    <View style={styles.root}>
      <View style={styles.search}>
        <Ionicons name="search-outline" size={layout.iconSm} color={colors.textMuted} />
        <TextInput
          style={styles.input}
          placeholder="Buscar categoria ou subcategoria"
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          accessibilityLabel="Buscar categoria ou subcategoria"
        />
        {isSearching ? (
          <TouchableOpacity
            style={styles.clear}
            onPress={() => setQuery('')}
            accessibilityRole="button"
            accessibilityLabel="Limpar busca"
          >
            <Ionicons name="close-circle" size={layout.iconMd} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>
      {isSearching ? (
        <FlatList
          key="results"
          data={results}
          keyExtractor={(r) => `${r.categoryId}|${r.subcategory ?? ''}`}
          renderItem={renderResult}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={<Text style={styles.empty}>Nenhuma categoria com esse nome.</Text>}
        />
      ) : (
        <FlatList
          key="all"
          data={categories}
          keyExtractor={(c) => c.id}
          renderItem={renderCategory}
          ListHeaderComponent={header}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={20}
          ListEmptyComponent={<Text style={styles.empty}>Nenhuma categoria ativa para este tipo de lançamento.</Text>}
        />
      )}
    </View>
  );
};

interface RowProps {
  category: Category;
  label: string;
  caption?: string;
  selected: boolean;
  /** Só para quem abre subcategorias */
  expanded?: boolean;
  onPress: () => void;
}

const Row: React.FC<RowProps> = ({ category, label, caption, selected, expanded, onPress }) => (
  <TouchableOpacity
    style={styles.row}
    onPress={onPress}
    activeOpacity={0.7}
    accessibilityRole="button"
    accessibilityState={{ selected, expanded }}
    accessibilityLabel={caption ? `${label}, ${caption}` : label}
  >
    <View style={[styles.bubble, { backgroundColor: withAlpha(category.color, 0.16) }]}>
      <MaterialIcons
        name={category.icon as React.ComponentProps<typeof MaterialIcons>['name']}
        size={layout.iconMd}
        color={category.color}
      />
    </View>
    <View style={styles.texts}>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      {caption ? (
        <Text style={styles.caption} numberOfLines={1}>
          {caption}
        </Text>
      ) : null}
    </View>
    {expanded !== undefined ? (
      <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={layout.iconSm} color={colors.textMuted} />
    ) : selected ? (
      <Ionicons name="checkmark" size={layout.iconMd} color={category.color} />
    ) : null}
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  root: { flex: 1, gap: spacing[6] },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    minHeight: layout.touchTarget,
    paddingLeft: spacing[6],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  input: { flex: 1, minHeight: layout.touchTarget, color: colors.textPrimary, fontSize: typography.size.md },
  clear: { width: layout.touchTarget, height: layout.touchTarget, alignItems: 'center', justifyContent: 'center' },
  header: { gap: spacing[5], paddingBottom: spacing[3] },
  sectionTitle: { ...typography.text.caption, color: colors.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] },
  chip: { minHeight: layout.touchTarget, maxWidth: '100%' },
  subs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
    paddingLeft: spacing[20] + spacing[4],
    paddingBottom: spacing[6],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[6], minHeight: layout.rowMinHeight },
  bubble: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1 },
  label: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  empty: { ...typography.text.caption, color: colors.textSecondary, paddingVertical: spacing[12], textAlign: 'center' },
});
