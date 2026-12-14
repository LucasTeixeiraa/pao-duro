import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Chip } from '../ui';
import { SettingsGroup, SettingsRow } from './SettingsRow';

/** Grupo "Lembretes" de Ajustes: avisos de faturas, contas fixas, lembrete diário e antecedência. */
export const ReminderSettings: React.FC = () => {
  const { notificationPrefs, updateNotificationPrefs } = useFinancial();

  const setPref = (patch: Partial<typeof notificationPrefs>) =>
    void updateNotificationPrefs({ ...notificationPrefs, ...patch });

  return (
  <SettingsGroup title="Lembretes">
    <SettingsRow
      icon="card-outline"
      color={colors.secondary}
      label="Vencimento de faturas"
      description="Avisar antes do vencimento dos cartões"
      switchValue={notificationPrefs.dueDateRemindersEnabled}
      onSwitchChange={(value) => setPref({ dueDateRemindersEnabled: value })}
      divider
    />
    <SettingsRow
      icon="notifications-outline"
      color={colors.warning}
      label="Contas fixas"
      description="Avisar antes dos vencimentos do mês"
      switchValue={notificationPrefs.fixedExpenseRemindersEnabled}
      onSwitchChange={(value) => setPref({ fixedExpenseRemindersEnabled: value })}
      divider
    />
    <SettingsRow
      icon="alarm-outline"
      label="Lembrete diário (21h)"
      description="Convite para registrar os gastos do dia"
      switchValue={notificationPrefs.dailyReminderEnabled}
      onSwitchChange={(value) => setPref({ dailyReminderEnabled: value })}
      divider
    />
    <View style={styles.daysRow}>
      <Text style={styles.caption}>Avisar com antecedência de</Text>
      <View style={styles.chips}>
        {[1, 2, 3].map((days) => (
          <Chip
            key={days}
            label={days === 1 ? '1 dia' : `${days} dias`}
            selected={notificationPrefs.reminderDaysBefore === days}
            onPress={() => setPref({ reminderDaysBefore: days })}
          />
        ))}
      </View>
    </View>
  </SettingsGroup>
  );
};

const styles = StyleSheet.create({
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  daysRow: {
    paddingHorizontal: layout.cardPadding,
    paddingVertical: spacing[6],
    gap: spacing[4],
  },
  chips: {
    flexDirection: 'row',
    gap: spacing[4],
  },
});
