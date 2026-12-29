import React from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useSheet } from '../../hooks/useSheet';
import { installWebApp, protectStorage, useWebApp } from '../../services/webApp';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { ModalSheet } from '../ui';
import { SettingsGroup, SettingsRow } from '../settings/SettingsRow';
import { BackupReminderChips } from './BackupReminderChips';
import { InstallGuide } from './InstallGuide';

async function askProtection() {
  if (await protectStorage()) return;
  Alert.alert(
    'O navegador não liberou',
    'Ele ainda pode apagar seus dados se faltar espaço ou se você ficar dias sem abrir o app. Instalar o app costuma resolver. Até lá, mantenha o backup em dia.'
  );
}

/** Grupo "Versão web" de Ajustes: lembrete do backup, proteção dos dados e instalação. */
export const WebAppSettings: React.FC = () => {
  const { install, protected: safe } = useWebApp();
  const guide = useSheet();

  return (
    <>
      <SettingsGroup title="Versão web">
        <SettingsRow
          icon="save-outline"
          color={colors.warning}
          label="Lembrar do backup"
          description="O aviso aparece no Início quando algo mudou"
        />
        <View style={[styles.chips, styles.divider]}>
          <BackupReminderChips />
        </View>
        {install === 'installed' ? null : (
          <SettingsRow
            icon="download-outline"
            label="Instalar o app"
            description="Abre em janela própria e funciona sem internet"
            onPress={() => (install === 'prompt' ? void installWebApp() : guide.open())}
            divider
          />
        )}
        <SettingsRow
          icon="shield-checkmark-outline"
          color={safe === false ? colors.warning : colors.income}
          label="Proteção dos dados"
          description={
            safe === false
              ? 'O navegador pode apagar tudo. Toque para pedir que não'
              : 'O navegador não apaga seus dados sozinho'
          }
          badge={safe === null ? undefined : safe ? 'Ligada' : 'Desligada'}
          badgeColor={safe ? colors.income : colors.warning}
          onPress={safe === false ? () => void askProtection() : undefined}
        />
      </SettingsGroup>

      <ModalSheet visible={guide.visible} onClose={guide.close} title="Instalar o app">
        <View style={styles.sheet}>
          <InstallGuide way={install} />
          {install === 'apple' || install === 'inside-app' ? (
            <Text style={styles.caption}>
              O app instalado começa vazio. Se você já lançou algo aqui, baixe o backup antes e restaure por lá.
            </Text>
          ) : null}
        </View>
      </ModalSheet>
    </>
  );
};

const styles = StyleSheet.create({
  chips: { paddingHorizontal: layout.cardPadding, paddingBottom: spacing[6] },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  sheet: { gap: layout.cardGap, paddingBottom: spacing[8] },
  caption: { ...typography.text.caption, color: colors.textSecondary },
});
