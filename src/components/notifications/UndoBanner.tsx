import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, withAlpha } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button, IconButton } from '../ui';

interface UndoBannerProps {
  count: number;
  onUndo: () => Promise<void>;
  onClose: () => void;
}

/** Aviso calmo depois de um lote: fica até o usuário fechar ou fazer outra coisa. */
export const UndoBanner: React.FC<UndoBannerProps> = ({ count, onUndo, onClose }) => (
  <View style={styles.banner} accessibilityLiveRegion="polite">
    <Text style={styles.text}>
      {count === 1 ? '1 lançamento criado' : `${count} lançamentos criados`}
    </Text>
    <Button label="Desfazer" size="sm" variant="ghost" onPress={onUndo} />
    <IconButton icon="close" variant="ghost" accessibilityLabel="Fechar aviso" onPress={onClose} />
  </View>
);

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingLeft: spacing[8],
    borderRadius: radius.md,
    backgroundColor: withAlpha(colors.income, 0.12),
  },
  text: {
    ...typography.text.bodyStrong,
    color: colors.textPrimary,
    flex: 1,
  },
});
