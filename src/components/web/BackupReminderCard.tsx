import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { isWeb } from '../../constants/platform';
import { useBackupActions } from '../../hooks/useBackupActions';
import { useBackupReminder } from '../../hooks/useBackupReminder';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button, Card } from '../ui';

const noop = () => {};

function caption({ days, hasFile }: { days: number; hasFile: boolean }): string {
  if (!hasFile) return 'Você ainda não tem nenhum, e seus dados ficam só neste navegador.';
  return `O último é de ${days === 1 ? 'ontem' : `${days} dias atrás`}, e já houve mudanças.`;
}

const WebReminder: React.FC = () => {
  const { reminder, reload, snooze } = useBackupReminder();
  const { busy, saveFile } = useBackupActions(false, noop);
  if (!reminder) return null;

  return (
    <Card variant="default" style={styles.card}>
      <View style={styles.row}>
        <View style={styles.icon}>
          <Ionicons name="save-outline" size={layout.iconMd} color={colors.warning} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.title}>Baixe seu backup</Text>
          <Text style={styles.caption}>{caption(reminder)}</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Button label="Amanhã" variant="ghost" size="sm" disabled={busy !== null} onPress={snooze} />
        <Button
          label="Baixar"
          icon="download-outline"
          size="sm"
          loading={busy === 'export'}
          onPress={() => saveFile().then(reload)}
        />
      </View>
    </Card>
  );
};

/** Início › aviso de baixar o backup. Só na web: lá não há Google Drive, e o navegador pode ser limpo. */
export const BackupReminderCard: React.FC = () => (isWeb ? <WebReminder /> : null);

const styles = StyleSheet.create({
  card: { gap: spacing[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[6] },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(colors.warning, 0.16),
  },
  texts: { flex: 1 },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing[4] },
});
