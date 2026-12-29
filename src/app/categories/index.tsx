import React, { useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CategoryEditModal } from '../../components/categories/CategoryEditModal';
import { CategoryRow } from '../../components/categories/CategoryRow';
import { CategoryMergeSheet } from '../../components/CategoryMergeSheet';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SettingsRow } from '../../components/settings/SettingsRow';
import {
  Button,
  Card,
  Chip,
  ConfirmActionModal,
  EmptyState,
  IconButton,
  ScreenHeader,
} from '../../components/ui';
import { useFinancial } from '../../context/FinancialContext';
import { useCategoryManager } from '../../hooks/useCategoryManager';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

const FILTERS = [
  { key: 'todas', label: 'Todas' },
  { key: 'despesa_variavel', label: 'Variáveis' },
  { key: 'despesa_fixa', label: 'Fixas' },
  { key: 'receita', label: 'Receitas' },
] as const;

export default function CategoriesScreen() {
  const router = useRouter();
  const {
    activeFilter, setActiveFilter, searchQuery, setSearchQuery,
    editingCategory, setEditingCategory, showInactive, setShowInactive,
    toInactivate, setToInactivate, isInactivating, counts,
    filteredCategories, inactiveCategories, handleMove, handleToggleActive,
    confirmInactivate, updateCategory,
  } = useCategoryManager();
  const { accounts, isPrivacyMode } = useFinancial();
  const [mergeVisible, setMergeVisible] = useState(false);
  const [ordering, setOrdering] = useState(false);

  return (
    <ScreenContainer>
      <ScreenHeader
        title="Categorias"
        onBack={() => router.back()}
        right={
          <IconButton
            icon="add"
            color={colors.primary}
            onPress={() => router.push('/categories/new')}
            accessibilityLabel="Nova categoria"
          />
        }
      />

      <View style={styles.content}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={layout.iconMd} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar categoria ou subcategoria"
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            accessibilityLabel="Buscar categoria ou subcategoria"
          />
          {searchQuery.length > 0 ? (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              hitSlop={14}
              accessibilityRole="button"
              accessibilityLabel="Limpar busca"
            >
              <Ionicons name="close-circle" size={layout.iconMd} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.chips}>
          {FILTERS.map((f) => (
            <Chip
              key={f.key}
              label={`${f.label} ${counts[f.key]}`}
              selected={activeFilter === f.key}
              onPress={() => setActiveFilter(f.key)}
            />
          ))}
        </View>

        {filteredCategories.length > 0 ? (
          <Card variant="default" padding="none">
            {filteredCategories.map((cat, index) => (
              <CategoryRow
                key={cat.id}
                category={cat}
                account={accounts.find((a) => a.id === cat.accountId)}
                isPrivacyMode={isPrivacyMode}
                divider={index < filteredCategories.length - 1}
                onPress={() => setEditingCategory(cat)}
                ordering={
                  ordering
                    ? {
                        isFirst: index === 0,
                        isLast: index === filteredCategories.length - 1,
                        onMove: (direction) => handleMove(index, direction),
                      }
                    : undefined
                }
              />
            ))}
          </Card>
        ) : (
          <Card variant="default">
            <EmptyState
              compact
              icon="folder-open-outline"
              title="Nenhuma categoria encontrada"
              description="Mude o filtro ou crie uma categoria nova."
              actionLabel="Nova categoria"
              onAction={() => router.push('/categories/new')}
            />
          </Card>
        )}

        {/* Inativas: fora dos lançamentos e filtros, mas com o histórico preservado */}
        {inactiveCategories.length > 0 ? (
          <Card variant="default" padding="none">
            <SettingsRow
              icon="eye-off-outline"
              color={colors.textMuted}
              label="Inativas"
              description="Fora dos lançamentos; o histórico continua"
              badge={String(inactiveCategories.length)}
              onPress={() => setShowInactive((v) => !v)}
              divider={showInactive}
            />
            {showInactive
              ? inactiveCategories.map((cat, index) => (
                  <CategoryRow
                    key={cat.id}
                    category={cat}
                    isPrivacyMode={isPrivacyMode}
                    divider={index < inactiveCategories.length - 1}
                    onPress={() => setEditingCategory(cat)}
                  />
                ))
              : null}
          </Card>
        ) : null}

        <View>
          <Button
            label={ordering ? 'Concluir ordem' : 'Mudar a ordem'}
            icon={ordering ? 'checkmark' : 'swap-vertical'}
            variant="ghost"
            fullWidth
            onPress={() => setOrdering((v) => !v)}
          />
          <Button
            label="Juntar categorias parecidas"
            icon="git-merge-outline"
            variant="ghost"
            fullWidth
            onPress={() => setMergeVisible(true)}
          />
        </View>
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

      <CategoryEditModal
        visible={!!editingCategory}
        category={editingCategory}
        onClose={() => setEditingCategory(null)}
        onSave={(updatedCat, renames) => updateCategory(updatedCat, renames)}
        onToggleActive={(cat) => void handleToggleActive(cat)}
      />
      <CategoryMergeSheet visible={mergeVisible} onClose={() => setMergeVisible(false)} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing[6], paddingTop: spacing[4] },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing[6],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, ...typography.text.body, color: colors.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] },
});
