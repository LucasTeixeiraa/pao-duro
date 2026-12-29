import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { layout } from '../theme/spacing';

interface ColumnsProps {
  /** Vem primeiro quando empilha */
  left: React.ReactNode;
  right: React.ReactNode;
}

/**
 * Duas colunas no computador. Nas outras larguras, os mesmos blocos empilhados, sem nenhuma
 * caixa em volta: o espaço entre eles é o da tela.
 */
export const Columns: React.FC<ColumnsProps> = ({ left, right }) => {
  const expanded = useBreakpoint() === 'expanded';
  if (!expanded) {
    return (
      <>
        {left}
        {right}
      </>
    );
  }
  return (
    <View style={styles.row}>
      <View style={styles.column}>{left}</View>
      <View style={styles.column}>{right}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: layout.sectionGap },
  // minWidth 0: sem isto um texto longo alarga a coluna
  column: { flex: 1, minWidth: 0, gap: layout.cardGap },
});
