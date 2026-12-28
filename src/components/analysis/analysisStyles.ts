import { StyleSheet } from 'react-native';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

/** Cor única dos gráficos de gasto: o cinza fica para o que é só comparação. */
export const chartAccent = colors.info;

export const analysisStyles = StyleSheet.create({
  card: { gap: spacing[5] },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  muted: { ...typography.text.caption, color: colors.textMuted },
  headline: { ...typography.monetary.title, color: colors.textPrimary },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[6], minHeight: layout.rowMinHeight },
  bubble: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  right: { alignItems: 'flex-end' },
  rowValue: { ...typography.monetary.body, color: colors.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] },
});
