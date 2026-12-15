import React from 'react';
import { StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { AppLogo, IconButton, ScreenHeader } from './ui';
import { useFinancial } from '../context/FinancialContext';
import { colors } from '../theme/colors';

interface TopHudHeaderProps {
  title: string;
  subtitle?: string;
  style?: StyleProp<ViewStyle>;
  /** Atalhos extras da tela (ex.: menu `⋯` do Início), à direita de Ajustes */
  actions?: React.ReactNode;
}

/**
 * Cabeçalho das abas com marca: o mesmo `ScreenHeader` das outras telas,
 * com logo, título e os atalhos de Nuvem, Privacidade e Ajustes.
 */
export const TopHudHeader: React.FC<TopHudHeaderProps> = ({ title, subtitle, style, actions }) => {
  const router = useRouter();
  const { isPrivacyMode, togglePrivacyMode } = useFinancial();

  return (
    <ScreenHeader
      title={title}
      subtitle={subtitle}
      left={<AppLogo size={32} />}
      style={[styles.header, style]}
      right={
        <>
          <IconButton
            icon="cloud-done-outline"
            color={colors.primary}
            onPress={() => router.push('/settings')}
            accessibilityLabel="Backup e sincronização"
          />
          <IconButton
            icon={isPrivacyMode ? 'eye-off-outline' : 'eye-outline'}
            color={isPrivacyMode ? colors.primary : colors.textSecondary}
            onPress={() => void togglePrivacyMode()}
            accessibilityLabel={isPrivacyMode ? 'Mostrar valores' : 'Ocultar valores'}
          />
          <IconButton
            icon="settings-outline"
            color={colors.textSecondary}
            onPress={() => router.push('/settings')}
            accessibilityLabel="Ajustes"
          />
          {actions}
        </>
      }
    />
  );
};

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 0,
  },
});

export default TopHudHeader;
