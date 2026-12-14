import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layout } from '../theme/spacing';

/**
 * Espaço que o conteúdo rolável de uma aba deve deixar no fim para não ficar
 * escondido atrás da barra de abas flutuante (considera a área segura do aparelho).
 */
export function useTabBarClearance(): number {
  const insets = useSafeAreaInsets();
  return layout.tabBarHeight + Math.max(insets.bottom, layout.tabBarOffset) + layout.sectionGap;
}
