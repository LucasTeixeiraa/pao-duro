import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Account, Category, TransactionClassification } from '../../types';
import { Button, Chip, ModalSheet } from '../ui';

export type StatementTypeFilter = 'todas' | TransactionClassification;

const TYPE_FILTERS: { key: StatementTypeFilter; label: string; color: string }[] = [
  { key: 'todas', label: 'Tudo', color: colors.primary },
  { key: 'despesa_variavel', label: 'Variáveis', color: colors.expense },
  { key: 'despesa_fixa', label: 'Fixas', color: colors.warning },
  { key: 'receita', label: 'Receitas', color: colors.income },
  { key: 'transferencia_interna', label: 'Transferências', color: colors.secondary },
  { key: 'ajuste_saldo', label: 'Ajustes', color: colors.textMuted },
  { key: 'pagamento_fatura', label: 'Faturas', color: colors.textMuted },
];

interface StatementFiltersProps {
  search: string;
  onChangeSearch: (text: string) => void;
  typeFilter: StatementTypeFilter;
  onChangeType: (type: StatementTypeFilter) => void;
  /** Categorias do tipo selecionado (vazio esconde a linha de categorias) */
  categories: Category[];
  categoryId: string | null;
  onChangeCategory: (id: string | null) => void;
  /** Contas para filtrar (vazio esconde a linha de contas) */
  accounts: Account[];
  accountId: string | null;
  onChangeAccount: (id: string | null) => void;
  /** Mostra o filtro "Só divididas" (casal pareado) */
  showSharedFilter: boolean;
  onlyShared: boolean;
  onChangeOnlyShared: (value: boolean) => void;
}

/**
 * Busca + tipo (sempre visíveis) do Extrato. Conta, categoria e "só divididas"
 * ficam numa folha atrás do botão "Filtros (n)", para a lista começar mais acima.
 */
export const StatementFilters: React.FC<StatementFiltersProps> = ({
  search,
  onChangeSearch,
  typeFilter,
  onChangeType,
  categories,
  categoryId,
  onChangeCategory,
  accounts,
  accountId,
  onChangeAccount,
  showSharedFilter,
  onlyShared,
  onChangeOnlyShared,
}) => {
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const activeCount = (accountId ? 1 : 0) + (categoryId ? 1 : 0) + (onlyShared ? 1 : 0);
  const showAccounts = accounts.length > 1;
  const hasSecondary = showAccounts || categories.length > 0 || showSharedFilter;

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <TouchableOpacity
          style={styles.search}
          activeOpacity={1}
          onPress={() => inputRef.current?.focus()}
          accessible={false}
        >
          <Ionicons name="search" size={layout.iconMd} color={colors.textMuted} />
          <TextInput
            ref={inputRef}
            style={styles.searchInput}
            placeholder="Descrição, categoria, valor ou data (15/11)"
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={onChangeSearch}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Buscar lançamentos"
          />
          {search.length > 0 ? (
            <TouchableOpacity
              onPress={() => onChangeSearch('')}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Limpar busca"
            >
              <Ionicons name="close-circle" size={layout.iconMd} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </TouchableOpacity>
        {hasSecondary ? (
          <TouchableOpacity
            style={[styles.filterButton, activeCount > 0 && styles.filterButtonActive]}
            onPress={() => setSheetVisible(true)}
            accessibilityRole="button"
            accessibilityLabel={`Filtros${activeCount > 0 ? `, ${activeCount} ativos` : ''}`}
          >
            <Ionicons
              name="options-outline"
              size={layout.iconMd}
              color={activeCount > 0 ? colors.primaryLight : colors.textSecondary}
            />
            <Text style={[styles.filterLabel, activeCount > 0 && styles.filterLabelActive]}>
              Filtros{activeCount > 0 ? ` (${activeCount})` : ''}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Tipos quebram em linhas: nenhum chip fica cortado na borda */}
      <View style={styles.chipWrap}>
        {TYPE_FILTERS.map((f) => (
          <Chip
            key={f.key}
            label={f.label}
            color={f.color}
            selected={typeFilter === f.key}
            onPress={() => onChangeType(f.key)}
          />
        ))}
      </View>

      <ModalSheet
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        title="Filtros"
        subtitle="Somam-se à busca e ao tipo"
        scrollable
      >
        <View style={styles.sheet}>
          {showSharedFilter ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Casal</Text>
              <View style={styles.chipWrap}>
                <Chip
                  label="Só divididas"
                  icon="people-outline"
                  color={colors.couple}
                  selected={onlyShared}
                  onPress={() => onChangeOnlyShared(!onlyShared)}
                />
              </View>
            </View>
          ) : null}

          {showAccounts ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Conta</Text>
              <View style={styles.chipWrap}>
                <Chip label="Todas" selected={accountId === null} onPress={() => onChangeAccount(null)} />
                {accounts.map((acc) => (
                  <Chip
                    key={acc.id}
                    label={acc.name}
                    color={acc.color}
                    dot
                    selected={accountId === acc.id}
                    onPress={() => onChangeAccount(accountId === acc.id ? null : acc.id)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {categories.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Categoria</Text>
              <View style={styles.chipWrap}>
                <Chip label="Todas" selected={categoryId === null} onPress={() => onChangeCategory(null)} />
                {categories.map((cat) => (
                  <Chip
                    key={cat.id}
                    label={cat.name}
                    color={cat.color}
                    dot
                    selected={categoryId === cat.id}
                    onPress={() => onChangeCategory(categoryId === cat.id ? null : cat.id)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.sheetActions}>
            <View style={styles.flex}>
              <Button
                label="Limpar"
                variant="ghost"
                fullWidth
                disabled={activeCount === 0}
                onPress={() => {
                  onChangeAccount(null);
                  onChangeCategory(null);
                  onChangeOnlyShared(false);
                }}
              />
            </View>
            <View style={styles.flex}>
              <Button label="Ver lançamentos" fullWidth onPress={() => setSheetVisible(false)} />
            </View>
          </View>
        </View>
      </ModalSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing[5],
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  search: {
    flex: 1,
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
  searchInput: {
    flex: 1,
    ...typography.text.body,
    color: colors.textPrimary,
    paddingVertical: spacing[4],
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing[6],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  filterButtonActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  filterLabel: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontWeight: typography.weight.bold,
  },
  filterLabelActive: {
    color: colors.primaryLight,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
  sheet: {
    gap: spacing[10],
    paddingBottom: spacing[6],
  },
  section: {
    gap: spacing[5],
  },
  sectionTitle: {
    ...typography.text.caption,
    color: colors.textMuted,
    fontWeight: typography.weight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: spacing[6],
  },
  flex: {
    flex: 1,
  },
});
