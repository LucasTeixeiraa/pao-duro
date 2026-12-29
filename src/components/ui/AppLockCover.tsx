import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { requestAppUnlock, useAppLockStatus } from '../../hooks/appLockStore';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button } from './Button';

/**
 * Tela de bloqueio. Fica por cima do app e, como cada folha abre em outra janela, também por
 * cima de cada `ModalSheet`: senão um toque no widget ou num aviso mostraria a conta sem desbloquear.
 */
export const AppLockCover: React.FC = () => {
  const status = useAppLockStatus();
  if (status === 'open') return null;
  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      {status === 'locked' ? (
        <View style={styles.content}>
          <Ionicons name="lock-closed" size={48} color={colors.primary} />
          <Text style={styles.title}>Pão Duro bloqueado</Text>
          <Text style={styles.subtitle}>Use a digital ou o PIN do celular para ver suas finanças.</Text>
          <Button label="Desbloquear" icon="finger-print" onPress={requestAppUnlock} />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
    zIndex: 1000,
    elevation: 1000,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
    gap: spacing[6],
    paddingHorizontal: spacing[12],
  },
  title: {
    ...typography.text.screenTitle,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.text.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
