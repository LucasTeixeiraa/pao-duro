import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { BackupReminderFrequency } from '../../domain/home/backupReminder';
import { useBackupReminderFrequency } from '../../hooks/useBackupReminder';
import { spacing } from '../../theme/spacing';
import { Chip } from '../ui';

const OPTIONS: { value: BackupReminderFrequency; label: string }[] = [
  { value: 'daily', label: 'Todo dia' },
  { value: 'weekly', label: 'Toda semana' },
  { value: 'off', label: 'Não lembrar' },
];

/** De quanto em quanto tempo o Início lembra de baixar o backup. */
export const BackupReminderChips: React.FC = () => {
  const [frequency, choose] = useBackupReminderFrequency();
  return (
    <View style={styles.chips}>
      {OPTIONS.map(({ value, label }) => (
        <Chip key={value} label={label} selected={frequency === value} onPress={() => choose(value)} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] },
});
