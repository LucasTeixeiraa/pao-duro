import React from 'react';
import { colors } from '../theme/colors';
import { IconButton, ScreenHeader } from './ui';

interface CategoriesHeaderProps {
  onBack: () => void;
  onMerge: () => void;
  onAdd: () => void;
}

/** Cabeçalho da tela de Categorias: voltar, título, mesclar e nova. */
export const CategoriesHeader: React.FC<CategoriesHeaderProps> = ({ onBack, onMerge, onAdd }) => (
  <ScreenHeader
    title="Categorias"
    onBack={onBack}
    right={
      <>
        <IconButton
          icon="git-merge-outline"
          color={colors.textSecondary}
          onPress={onMerge}
          accessibilityLabel="Mesclar categorias parecidas"
        />
        <IconButton icon="add" color={colors.primary} onPress={onAdd} accessibilityLabel="Nova categoria" />
      </>
    }
  />
);
