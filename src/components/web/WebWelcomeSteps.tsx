import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { InstallWay, installWebApp, useWebApp } from '../../services/webApp';
import { colors } from '../../theme/colors';
import { layout } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button } from '../ui';
import { NoticeCard } from '../welcome/WelcomeSteps';
import { BackupReminderChips } from './BackupReminderChips';
import { InstallGuide } from './InstallGuide';

/** Primeiro uso no iPhone: a aba do Safari e o app instalado não dividem os dados. */
export const InstallStep: React.FC<{ way: InstallWay }> = ({ way }) => (
  <View style={styles.step}>
    <InstallGuide way={way} />
    <Text style={styles.caption}>
      Sem instalar, o navegador pode apagar tudo depois de alguns dias sem uso.
    </Text>
  </View>
);

/** Último passo do primeiro uso na web. */
export const YourDataStep: React.FC = () => {
  const { install } = useWebApp();
  return (
    <View style={styles.step}>
      <NoticeCard
        icon="save-outline"
        color={colors.warning}
        title="Lembrar de baixar o backup"
        text="Se você trocar de aparelho ou limpar o navegador, é o arquivo que traz tudo de volta."
      >
        <BackupReminderChips />
      </NoticeCard>
      {install === 'prompt' ? (
        <NoticeCard
          icon="download-outline"
          color={colors.primary}
          title="Instalar o app"
          text="Abre em janela própria e funciona sem internet."
        >
          <Button label="Instalar" icon="download-outline" variant="secondary" fullWidth onPress={installWebApp} />
        </NoticeCard>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  step: { gap: layout.cardGap },
  caption: { ...typography.text.caption, color: colors.textSecondary },
});
