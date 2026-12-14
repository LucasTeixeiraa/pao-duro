import { useCallback, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { useFinancial } from '../context/FinancialContext';
import { Category, CategoryClassification } from '../types';
import { normalizeText } from '../utils/text';

export type CategoryFilterTab = 'todas' | CategoryClassification;

/**
 * Lógica da tela de Categorias: filtro/busca, ativas × inativas, setas de ordem
 * (trocam com a vizinha visível) e inativação com confirmação.
 */
export function useCategoryManager() {
  const {
    allCategories,
    updateCategory,
    moveCategory,
    setCategoryActive,
    countCategoryTransactions,
  } = useFinancial();

  const [activeFilter, setActiveFilter] = useState<CategoryFilterTab>('todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [toInactivate, setToInactivate] = useState<{ category: Category; count: number } | null>(null);
  const [isInactivating, setIsInactivating] = useState(false);

  const activeCategories = useMemo(
    () => allCategories.filter((c) => c.isActive !== false),
    [allCategories]
  );

  // Contagem por classificação (só as ativas)
  const counts = useMemo(() => {
    return {
      todas: activeCategories.length,
      despesa_fixa: activeCategories.filter((c) => c.classification === 'despesa_fixa').length,
      despesa_variavel: activeCategories.filter((c) => c.classification === 'despesa_variavel').length,
      receita: activeCategories.filter((c) => c.classification === 'receita').length,
    };
  }, [activeCategories]);

  // Filtro + busca (sem acento/maiúsculas), preservando a ordem
  const matches = useCallback(
    (cat: Category) => {
      if (activeFilter !== 'todas' && cat.classification !== activeFilter) return false;
      const query = normalizeText(searchQuery);
      if (!query) return true;
      return (
        normalizeText(cat.name).includes(query) ||
        cat.subcategories.some((sub) => normalizeText(sub).includes(query))
      );
    },
    [activeFilter, searchQuery]
  );

  const filteredCategories = useMemo(
    () => activeCategories.filter(matches).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [activeCategories, matches]
  );
  const inactiveCategories = useMemo(
    () => allCategories.filter((c) => c.isActive === false && matches(c)),
    [allCategories, matches]
  );

  // As setas trocam com a vizinha da lista que está na tela (respeita filtro e busca)
  const handleMove = (filteredIndex: number, direction: -1 | 1) => {
    const item = filteredCategories[filteredIndex];
    const neighbor = filteredCategories[filteredIndex + direction];
    if (!item || !neighbor) return;
    void moveCategory(item.id, neighbor.id);
  };

  const handleToggleActive = async (category: Category) => {
    if (category.isActive === false) {
      await setCategoryActive(category.id, true);
      return;
    }
    const count = await countCategoryTransactions(category.id);
    setToInactivate({ category, count });
  };

  const confirmInactivate = async () => {
    if (!toInactivate) return;
    setIsInactivating(true);
    try {
      await setCategoryActive(toInactivate.category.id, false);
      setToInactivate(null);
    } catch (err) {
      Alert.alert('Não foi possível inativar', err instanceof Error ? err.message : 'Tente novamente.');
    } finally {
      setIsInactivating(false);
    }
  };

  return {
    activeFilter,
    setActiveFilter,
    searchQuery,
    setSearchQuery,
    editingCategory,
    setEditingCategory,
    showInactive,
    setShowInactive,
    toInactivate,
    setToInactivate,
    isInactivating,
    counts,
    filteredCategories,
    inactiveCategories,
    handleMove,
    handleToggleActive,
    confirmInactivate,
    updateCategory,
  };
}
