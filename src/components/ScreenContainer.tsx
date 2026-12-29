import React from 'react';
import {
  ScrollView,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { contentMaxWidth } from '../theme/breakpoints';
import { colors } from '../theme/colors';
import { layout, spacing } from '../theme/spacing';

// ─── Props ────────────────────────────────────────────────────────────────────

interface ScreenContainerProps {
  children: React.ReactNode;
  /** Whether the content area should be scrollable (default: true) */
  scrollable?: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  /**
   * Override the horizontal padding applied to the content.
   * Padrão: a margem lateral das telas (16).
   */
  paddingHorizontal?: number;
  /** Optional RefreshControl element for pull-to-refresh */
  refreshControl?: React.ReactElement;
  /** Tela que usa duas colunas no computador (`Columns`) */
  wide?: boolean;
  /** Camada fixa por cima do conteúdo, fora da rolagem (ex.: aviso com Desfazer) */
  overlay?: React.ReactNode;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const ScreenContainer: React.FC<ScreenContainerProps> = ({
  children,
  scrollable = true,
  contentContainerStyle,
  style,
  paddingHorizontal = layout.screenPadding,
  refreshControl,
  overlay,
  wide = false,
}) => {
  const breakpoint = useBreakpoint();
  const maxWidth = contentMaxWidth(breakpoint, wide);
  const contentPadding: ViewStyle = {
    paddingHorizontal,
    paddingTop: 12,
    paddingBottom: 28,
    // Tela larga: conteúdo centralizado numa largura boa de ler
    ...(maxWidth !== undefined && { width: '100%', maxWidth, alignSelf: 'center' }),
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, breakpoint !== 'compact' && styles.roomy, style]}
      edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      {scrollable ? (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[contentPadding, contentContainerStyle]}
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
          // O sistema de toque segue a árvore React: folhas (Modal) renderizadas aqui
          // dentro herdam este ScrollView. Com o padrão "never", o 1º toque num botão
          // da folha com o teclado aberto só fechava o teclado (ex.: "Salvar regra").
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, contentPadding, contentContainerStyle]}>
          {children}
        </View>
      )}
      {overlay}
    </SafeAreaView>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  roomy: {
    paddingTop: spacing[8],
  },
  scrollView: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
});
