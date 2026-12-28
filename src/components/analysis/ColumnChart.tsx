import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, withAlpha } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { chartAccent } from './analysisStyles';

export interface ChartColumn {
  key: string;
  label: string;
  /** null = sem dado no período (não desenha barra) */
  value: number | null;
  /** O que o leitor de tela diz sobre a coluna */
  description: string;
}

interface ColumnChartProps {
  columns: ChartColumn[];
  selectedKey: string;
  onSelect: (key: string) => void;
  /** Linha tracejada de comparação (ex.: média) */
  reference?: number;
  /** Cor da coluna (padrão: a dos gráficos de gasto) */
  colorOf?: (value: number) => string;
}

const HEIGHT = 112;

/** Colunas com toque: a escolhida fica cheia, as outras apagadas. O valor aparece no texto acima do gráfico. */
export const ColumnChart: React.FC<ColumnChartProps> = ({ columns, selectedKey, onSelect, reference, colorOf }) => {
  const values = columns.map((c) => c.value ?? 0);
  const max = Math.max(0, reference ?? 0, ...values);
  const min = Math.min(0, ...values);
  const range = max - min || 1;
  const y = (value: number) => ((max - value) / range) * HEIGHT;

  return (
    <View>
      <View style={styles.plot}>
        <View style={[styles.baseline, { top: y(0) }]} />
        {columns.map((c) => {
          const selected = c.key === selectedKey;
          const color = c.value === null ? colors.textMuted : (colorOf?.(c.value) ?? chartAccent);
          const value = c.value ?? 0;
          const height = value === 0 ? 0 : Math.max(3, Math.abs(y(value) - y(0)));
          return (
            <Pressable
              key={c.key}
              style={styles.slot}
              onPress={() => onSelect(c.key)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={c.description}
            >
              <View
                style={[
                  styles.bar,
                  value < 0 ? styles.barDown : styles.barUp,
                  {
                    height,
                    top: value < 0 ? y(0) : y(0) - height,
                    backgroundColor: selected ? color : withAlpha(color, 0.38),
                  },
                ]}
              />
            </Pressable>
          );
        })}
        {reference ? <View pointerEvents="none" style={[styles.reference, { top: y(reference) }]} /> : null}
      </View>
      <View style={styles.labels} importantForAccessibility="no-hide-descendants">
        {columns.map((c) => (
          <Text key={c.key} style={[styles.label, c.key === selectedKey && styles.labelSelected]} numberOfLines={1}>
            {c.label}
          </Text>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  plot: { height: HEIGHT, flexDirection: 'row' },
  baseline: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.border },
  slot: { flex: 1, height: HEIGHT, alignItems: 'center' },
  bar: { position: 'absolute', width: '64%', maxWidth: 24 },
  barUp: { borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barDown: { borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  reference: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.textSecondary,
  },
  labels: { flexDirection: 'row', marginTop: spacing[3] },
  label: { ...typography.text.caption, fontSize: 11, flex: 1, textAlign: 'center', color: colors.textMuted, borderRadius: radius.sm },
  labelSelected: { color: colors.textPrimary, fontWeight: typography.weight.bold },
});
