import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CategoryCard } from '../../components/CategoryCard';
import { CategoryEditModal } from '../../components/categories/CategoryEditModal';
import { CategoriesHeader } from '../../components/CategoriesHeader';
import { CategoryMergeSheet } from '../../components/CategoryMergeSheet';
import { ScreenContainer } from '../../components/ScreenContainer';
import { ConfirmActionModal } from '../../components/ui';
import { useCategoryManager } from '../../hooks/useCategoryManager';
import { colors, withAlpha } from '../../theme/colors';

export default function CategoriesScreen() {
  const router = useRouter();
  const {
    activeFilter, setActiveFilter, searchQuery, setSearchQuery,
    editingCategory, setEditingCategory, showInactive, setShowInactive,
    toInactivate, setToInactivate, isInactivating, counts,
    filteredCategories, inactiveCategories, handleMove, handleToggleActive,
    confirmInactivate, updateCategory,
  } = useCategoryManager();
  const [mergeVisible, setMergeVisible] = useState(false);

  return (
    <ScreenContainer>
      <CategoriesHeader
        onBack={() => router.back()}
        onMerge={() => setMergeVisible(true)}
        onAdd={() => router.push('/categories/new')}
      />

      {/* Search Input */}
      <View style={styles.searchBar}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar categoria ou subcategoria..."
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
          clearButtonMode="while-editing"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterRow}>
        {(
          [
            { key: 'todas', label: 'Todas', count: counts.todas },
            { key: 'despesa_fixa', label: 'Desp. Fixas', count: counts.despesa_fixa },
            { key: 'despesa_variavel', label: 'Desp. Variáveis', count: counts.despesa_variavel },
            { key: 'receita', label: 'Receitas', count: counts.receita },
          ] as const
        ).map((tab) => {
          const isActive = activeFilter === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[
                styles.filterChip,
                isActive && styles.filterChipActive,
              ]}
              onPress={() => setActiveFilter(tab.key)}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.filterChipText,
                  isActive && styles.filterChipTextActive,
                ]}
              >
                {tab.label}
              </Text>
              <View
                style={[
                  styles.countBadge,
                  isActive && styles.countBadgeActive,
                ]}
              >
                <Text
                  style={[
                    styles.countBadgeText,
                    isActive && styles.countBadgeTextActive,
                  ]}
                >
                  {tab.count}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Categories List */}
      <View style={styles.list}>
        {filteredCategories.length > 0 ? (
          filteredCategories.map((cat, index) => (
            <CategoryCard
              key={cat.id}
              category={cat}
              index={index}
              totalCategories={filteredCategories.length}
              onEdit={(categoryToEdit) => setEditingCategory(categoryToEdit)}
              onToggleActive={handleToggleActive}
              onMoveUp={(i) => handleMove(i, -1)}
              onMoveDown={(i) => handleMove(i, 1)}
            />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Ionicons
              name="folder-open-outline"
              size={48}
              color={colors.textMuted}
            />
            <Text style={styles.emptyTitle}>Nenhuma categoria encontrada</Text>
            <Text style={styles.emptySubtitle}>
              Tente mudar o filtro ou cadastre uma nova categoria.
            </Text>
            <TouchableOpacity
              style={styles.emptyButton}
              onPress={() => router.push('/categories/new')}
            >
              <Text style={styles.emptyButtonText}>Cadastrar Categoria</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Inativas: fora dos lançamentos e filtros, mas com o histórico preservado */}
        {inactiveCategories.length > 0 ? (
          <>
            <TouchableOpacity
              style={styles.inactiveHeader}
              onPress={() => setShowInactive((v) => !v)}
              activeOpacity={0.7}
            >
              <Text style={styles.inactiveTitle}>Inativas ({inactiveCategories.length})</Text>
              <Ionicons
                name={showInactive ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={colors.textMuted}
              />
            </TouchableOpacity>
            {showInactive
              ? inactiveCategories.map((cat) => (
                  <CategoryCard
                    key={cat.id}
                    category={cat}
                    onEdit={(categoryToEdit) => setEditingCategory(categoryToEdit)}
                    onToggleActive={handleToggleActive}
                  />
                ))
              : null}
          </>
        ) : null}
      </View>

      <ConfirmActionModal
        visible={Boolean(toInactivate)}
        variant="warning"
        icon="eye-off-outline"
        title="Inativar categoria"
        description={
          toInactivate
            ? `"${toInactivate.category.name}" sai da lista de lançamentos e dos filtros. Você pode reativá-la quando quiser.`
            : ''
        }
        accountingEffect={
          toInactivate
            ? toInactivate.count > 0
              ? `Os ${toInactivate.count} lançamentos dela continuam no histórico, nos saldos e nos relatórios.`
              : 'Ela não tem lançamentos.'
            : undefined
        }
        confirmLabel="Inativar"
        isLoading={isInactivating}
        onClose={() => setToInactivate(null)}
        onConfirm={confirmInactivate}
      />

      {/* Modal de Edição de Categoria */}
      <CategoryEditModal
        visible={!!editingCategory}
        category={editingCategory}
        onClose={() => setEditingCategory(null)}
        onSave={(updatedCat, renames) => updateCategory(updatedCat, renames)}
      />
      <CategoryMergeSheet visible={mergeVisible} onClose={() => setMergeVisible(false)} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    height: 44,
    marginBottom: 12,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 14,
    flexWrap: 'wrap',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  filterChipTextActive: {
    color: colors.onAccent,
    fontWeight: '700',
  },
  countBadge: {
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
  },
  countBadgeActive: {
    backgroundColor: withAlpha(colors.onAccent, 0.25),
  },
  countBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textMuted,
  },
  countBadgeTextActive: {
    color: colors.onAccent,
  },
  list: {
    paddingBottom: 20,
  },
  inactiveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 4,
    marginTop: 8,
  },
  inactiveTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
    lineHeight: 18,
  },
  emptyButton: {
    backgroundColor: colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 12,
  },
  emptyButtonText: {
    color: colors.onAccent,
    fontSize: 13,
    fontWeight: '700',
  },
});
