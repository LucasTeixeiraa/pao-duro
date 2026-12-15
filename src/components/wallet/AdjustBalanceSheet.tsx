import React, { useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Account } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { formatCentsToBRL } from '../../utils/formatters';
import { Button, ModalSheet, MoneyField, TextField } from '../ui';
import { errorMessage, sheetStyles } from './sheetStyles';

interface AdjustBalanceSheetProps {
  visible: boolean;
  account: Account | null;
  onClose: () => void;
}

/** Corrige o saldo de uma conta para bater com o banco. */
export const AdjustBalanceSheet: React.FC<AdjustBalanceSheetProps> = ({ visible, account, onClose }) => {
  const { adjustAccountBalance, isPrivacyMode } = useFinancial();
  const currentCents = toCents(account?.balance ?? 0);
  // Modo privacidade: o campo nasce vazio (não expõe o saldo com o teclado aberto)
  // e só salva depois que o usuário digitar o saldo correto
  const [cents, setCents] = useState(isPrivacyMode ? 0 : currentCents);
  const [touched, setTouched] = useState(!isPrivacyMode);
  const [note, setNote] = useState('');
  const [createTx, setCreateTx] = useState(true);
  const [saving, setSaving] = useState(false);

  const diff = cents - currentCents;

  const handleSave = async () => {
    if (!account) return;
    setSaving(true);
    try {
      await adjustAccountBalance(account.id, fromCents(cents), note.trim() || undefined, createTx);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível ajustar o saldo', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet visible={visible} onClose={onClose} title="Ajustar saldo" subtitle={account?.name}>
      <View style={sheetStyles.form}>
        <MoneyField
          label="Saldo correto"
          hint={
            isPrivacyMode
              ? 'Informe o saldo que aparece no banco. Saldo atual oculto pelo modo privacidade.'
              : diff === 0
                ? 'Informe o saldo que aparece no banco.'
                : `Diferença de ${diff > 0 ? '+' : '−'}${formatCentsToBRL(Math.abs(diff))}`
          }
          cents={cents}
          onChangeCents={(value) => {
            setTouched(true);
            setCents(value);
          }}
          allowNegative
          autoFocus
        />
        <TextField
          label="Motivo (opcional)"
          value={note}
          onChangeText={setNote}
          placeholder="Ex.: rendimento, tarifa não lançada"
          maxLength={80}
        />
        <View style={styles.switchRow}>
          <View style={sheetStyles.flex}>
            <Text style={styles.switchTitle}>Registrar no extrato</Text>
            <Text style={styles.switchHint}>
              Cria um lançamento com a diferença, para o mês fechar certo.
            </Text>
          </View>
          <Switch
            value={createTx}
            onValueChange={setCreateTx}
            trackColor={{ false: colors.border, true: colors.primaryDark }}
            thumbColor={createTx ? colors.primaryLight : colors.textMuted}
            accessibilityLabel="Registrar o ajuste no extrato"
          />
        </View>
        <Button
          label="Ajustar saldo"
          icon="checkmark"
          size="lg"
          fullWidth
          loading={saving}
          disabled={!touched || diff === 0}
          onPress={() => void handleSave()}
        />
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
  },
  switchTitle: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  switchHint: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
});
