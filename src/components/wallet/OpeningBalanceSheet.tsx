import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Account } from '../../types';
import { formatCentsToBRL, maskValue } from '../../utils/formatters';
import { Button, ModalSheet, MoneyField } from '../ui';
import { errorMessage, sheetStyles } from './sheetStyles';
import { fromCents } from '../../utils/currencyMath';

interface OpeningBalanceSheetProps {
  visible: boolean;
  accounts: Account[];
  /** Fecha a folha (salvo ou dispensado): não volta a aparecer sozinha */
  onDone: () => void;
}

/**
 * Primeiro uso: pede o saldo atual de cada conta de uma vez.
 * Cada saldo informado vira um ajuste de saldo ("Saldo inicial"), que não conta
 * como receita nem despesa.
 */
export const OpeningBalanceSheet: React.FC<OpeningBalanceSheetProps> = ({
  visible,
  accounts,
  onDone,
}) => {
  const { adjustAccountBalance, isPrivacyMode } = useFinancial();
  const [centsById, setCentsById] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  const filled = accounts.filter((a) => (centsById[a.id] ?? 0) !== 0);
  const totalCents = filled.reduce((sum, a) => sum + (centsById[a.id] ?? 0), 0);

  const handleSave = async () => {
    setSaving(true);
    try {
      // Um ajuste por conta, em sequência (cada um abre a própria transação no banco)
      for (const account of filled) {
        await adjustAccountBalance(account.id, fromCents(centsById[account.id]), 'Saldo inicial', true);
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onDone();
    } catch (err) {
      Alert.alert('Não foi possível salvar os saldos', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onDone}
      title="Quanto tem em cada conta?"
      subtitle="Informe o saldo de hoje para o app começar certo"
      scrollable
    >
      <View style={sheetStyles.form}>
        <Text style={styles.hint}>
          Deixe em zero as contas que estão vazias. Dá para corrigir depois em Carteira › Ajustar.
        </Text>
        {accounts.map((account) => (
          <MoneyField
            key={account.id}
            label={account.name}
            cents={centsById[account.id] ?? 0}
            onChangeCents={(cents) => setCentsById((prev) => ({ ...prev, [account.id]: cents }))}
            allowNegative
          />
        ))}
        <Button
          label={
            filled.length > 0
              ? `Salvar saldos · ${maskValue(
                  `${totalCents < 0 ? '−' : ''}${formatCentsToBRL(Math.abs(totalCents))}`,
                  isPrivacyMode
                )}`
              : 'Salvar saldos'
          }
          icon="checkmark"
          size="lg"
          fullWidth
          loading={saving}
          disabled={filled.length === 0}
          onPress={() => void handleSave()}
        />
        <Button label="Agora não" variant="ghost" fullWidth onPress={onDone} disabled={saving} />
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  hint: {
    ...typography.text.caption,
    color: colors.textSecondary,
    marginBottom: -spacing[4],
  },
});
