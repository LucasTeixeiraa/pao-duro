import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LaunchForm } from '../../hooks/useLaunchForm';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button } from '../ui';

/** Depois de trocar a conta à mão: grava a escolha como conta padrão da forma de pagamento. */
export const LinkAccountChip: React.FC<{ form: LaunchForm }> = ({ form }) => {
  const [error, setError] = useState<string | null>(null);
  if (!form.canLinkAccount || !form.activeAccount || !form.activePaymentMethod) return null;

  const link = async () => {
    setError(null);
    try {
      await form.linkAccountToPayment();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível gravar a conta padrão.');
    }
  };

  return (
    <View style={styles.row}>
      <Button
        label={`Usar sempre ${form.activeAccount.name} com ${form.activePaymentMethod.name}`}
        icon="link-outline"
        variant="secondary"
        size="sm"
        fullWidth
        onPress={link}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { gap: spacing[2] },
  error: { ...typography.text.caption, color: colors.expense },
});
