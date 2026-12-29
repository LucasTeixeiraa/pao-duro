import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { applyUpdate, useWebApp } from '../../services/webApp';
import { DIALOG_WIDTH } from '../../theme/breakpoints';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button, IconButton } from '../ui';

/**
 * Versão web nova já baixada. Quem decide a hora é a pessoa: recarregar sozinho perderia o que
 * estivesse sendo digitado. Fica fora do banco, para aparecer até quando ele não abre.
 */
export const UpdateToast: React.FC = () => {
  const { updateReady } = useWebApp();
  const insets = useSafeAreaInsets();
  const [hidden, setHidden] = useState(false);
  if (!updateReady || hidden) return null;

  return (
    <Animated.View
      entering={FadeInUp.duration(180)}
      exiting={FadeOutUp.duration(150)}
      style={[styles.toast, { top: insets.top + spacing[4] }]}
      accessibilityLiveRegion="polite"
    >
      <Ionicons name="sparkles-outline" size={layout.iconMd} color={colors.primary} />
      <Text style={styles.text}>Versão nova disponível</Text>
      <Button label="Atualizar" size="sm" onPress={applyUpdate} />
      <IconButton
        icon="close"
        color={colors.textSecondary}
        onPress={() => setHidden(true)}
        accessibilityLabel="Deixar para depois"
      />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    width: '92%',
    maxWidth: DIALOG_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[5],
    paddingLeft: spacing[8],
    paddingRight: spacing[3],
    paddingVertical: spacing[3],
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  text: { ...typography.text.cardTitle, flex: 1, color: colors.textPrimary },
});
