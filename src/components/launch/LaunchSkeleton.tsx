import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { Card, Skeleton } from '../ui';

const ROWS = 3;

/** Placeholder das linhas de categoria/pagamento/conta enquanto o banco carrega. */
export const LaunchFieldsSkeleton: React.FC = () => (
  <Card variant="default" padding="none" accessibilityLabel="Carregando categorias e contas">
    {Array.from({ length: ROWS }, (_, i) => (
      <View key={i} style={[styles.row, i < ROWS - 1 && styles.divider]}>
        <Skeleton width={layout.touchTarget} height={layout.touchTarget} radius={radius.md} />
        <View style={styles.texts}>
          <Skeleton width="35%" height={11} />
          <Skeleton width="65%" height={16} />
        </View>
      </View>
    ))}
  </Card>
);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    minHeight: layout.rowMinHeight + spacing[4],
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing[4],
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  texts: {
    flex: 1,
    gap: spacing[3],
  },
});
