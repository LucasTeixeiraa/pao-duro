import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { isWeb } from '../../constants/platform';
import { useFinancial } from '../../context/FinancialContext';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Chip } from '../ui';
import { requestNotificationPermissions } from '../../services/notifications';
import { SettingsGroup, SettingsRow } from './SettingsRow';

/** Grupo "Lembretes" de Ajustes: avisos de faturas, contas fixas, lembrete diário, alerta de teto e antecedência. */
export const ReminderSettings: React.FC = () => {
  const { notificationPrefs, updateNotificationPrefs } = useFinancial();

  const setPref = (patch: Partial<typeof notificationPrefs>) =>
    void updateNotificationPrefs({ ...notificationPrefs, ...patch });

  // Ligar um aviso é o momento certo de pedir a permissão (o agendamento é automático)
  const setSwitch = (patch: Partial<typeof notificationPrefs>, value: boolean) => {
    setPref(patch);
    if (value) void requestNotificationPermissions();
  };

  // O navegador não avisa com o app fechado
  if (isWeb) return null;

  return (
  <SettingsGroup title="Lembretes">
    <SettingsRow
      icon="card-outline"
      color={colors.secondary}
      label="Vencimento de faturas"
      description="Avisar quando a fatura estiver para vencer"
      switchValue={notificationPrefs.dueDateRemindersEnabled}
      onSwitchChange={(value) => setSwitch({ dueDateRemindersEnabled: value }, value)}
      divider
    />
    <SettingsRow
      icon="notifications-outline"
      color={colors.warning}
      label="Contas fixas"
      description="Avisar no vencimento; toque no aviso para lançar"
      switchValue={notificationPrefs.fixedExpenseRemindersEnabled}
      onSwitchChange={(value) => setSwitch({ fixedExpenseRemindersEnabled: value }, value)}
      divider
    />
    <SettingsRow
      icon="alarm-outline"
      label="Lembrete diário (21h)"
      description="Convite para registrar os gastos do dia"
      switchValue={notificationPrefs.dailyReminderEnabled}
      onSwitchChange={(value) => setSwitch({ dailyReminderEnabled: value }, value)}
      divider
    />
    <SettingsRow
      icon="speedometer-outline"
      color={colors.expense}
      label="Alerta de teto"
      description="Avisar quando uma categoria chegar a 80% e a 100% do teto do mês"
      switchValue={notificationPrefs.budgetAlertsEnabled}
      onSwitchChange={(value) => setSwitch({ budgetAlertsEnabled: value }, value)}
      divider
    />
    <View style={styles.daysRow}>
      <Text style={styles.caption}>Quando avisar (de manhã)</Text>
      <View style={styles.chips}>
        {[0, 1, 2, 3].map((days) => (
          <Chip
            key={days}
            label={days === 0 ? 'No dia' : days === 1 ? '1 dia antes' : `${days} dias antes`}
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
    flexWrap: 'wrap',
    gap: spacing[4],
  },
});
