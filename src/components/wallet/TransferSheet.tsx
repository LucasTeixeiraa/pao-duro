import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { spacing } from '../../theme/spacing';
import { formatCurrency, getTodayDateTimeString, maskValue } from '../../utils/formatters';
import { Button, Chip, Field, ModalSheet, MoneyField, SegmentedControl, TextField } from '../ui';
import { AccountChips } from './AccountChips';
import { errorMessage, sheetStyles } from './sheetStyles';
import { fromCents } from '../../utils/currencyMath';

export type TransferKind = 'bank_to_bank' | 'bank_to_vault' | 'vault_to_bank';

export interface TransferPreset {
  kind?: TransferKind;
  accountId?: string;
  vaultId?: string;
  /** Valor já preenchido (ex.: o que falta do aporte programado) */
  cents?: number;
}

const KINDS = [
  { key: 'bank_to_bank', label: 'Entre contas', icon: 'swap-horizontal' },
  { key: 'bank_to_vault', label: 'Guardar', icon: 'cube-outline' },
  { key: 'vault_to_bank', label: 'Resgatar', icon: 'exit-outline' },
] as const;

interface TransferSheetProps {
  visible: boolean;
  preset: TransferPreset | null;
  onClose: () => void;
}

/**
 * Folha única de movimentação: entre contas, guardar na caixinha ou resgatar dela.
 * Tudo passa por `transferBetweenAccounts`, que ajusta os saldos na mesma operação.
 */
export const TransferSheet: React.FC<TransferSheetProps> = ({ visible, preset, onClose }) => {
  const { activeAccounts, savingsGoals, transferBetweenAccounts, isPrivacyMode } = useFinancial();

  const [kind, setKind] = useState<TransferKind>(preset?.kind ?? 'bank_to_bank');
  const [accountId, setAccountId] = useState<string | undefined>(() => {
    const vault = savingsGoals.find((g) => g.id === preset?.vaultId);
    return preset?.accountId ?? vault?.autoAccountId ?? vault?.accountId ?? activeAccounts[0]?.id;
  });
  const [destAccountId, setDestAccountId] = useState<string | undefined>(undefined);
  const [vaultId, setVaultId] = useState<string | undefined>(preset?.vaultId ?? savingsGoals[0]?.id);
  const [cents, setCents] = useState(preset?.cents ?? 0);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const account = activeAccounts.find((a) => a.id === accountId);
  const destAccount =
    activeAccounts.find((a) => a.id === destAccountId && a.id !== accountId) ??
    activeAccounts.find((a) => a.id !== accountId);
  const vault = savingsGoals.find((g) => g.id === vaultId);
  const money = (value: number) => maskValue(formatCurrency(value), isPrivacyMode);

  const handleConfirm = async () => {
    const amount = fromCents(cents);
    if (amount <= 0) {
      Alert.alert('Falta o valor', 'Informe um valor maior que zero.');
      return;
    }
    if (!account) {
      Alert.alert('Falta a conta', 'Selecione a conta.');
      return;
    }
    if (kind === 'bank_to_bank' && !destAccount) {
      Alert.alert('Falta o destino', 'Cadastre outra conta para transferir entre contas.');
      return;
    }
    if (kind !== 'bank_to_bank' && !vault) {
      Alert.alert('Falta a caixinha', 'Crie uma caixinha para guardar ou resgatar.');
      return;
    }
    setSaving(true);
    try {
      await transferBetweenAccounts({
        fromAccountId: account.id,
        toAccountId: kind === 'bank_to_bank' ? destAccount?.id : undefined,
        toSavingsGoalId: kind === 'bank_to_bank' ? undefined : vault?.id,
        amount,
        transferType: kind,
        date: getTodayDateTimeString(),
        note: note.trim() || undefined,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível transferir', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const vaultChips = (label: string) => (
    <Field
      label={label}
      hint={savingsGoals.length === 0 ? 'Nenhuma caixinha criada ainda.' : undefined}
    >
      <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {savingsGoals.map((g) => (
          <Chip
            key={g.id}
            label={`${g.name} · ${money(g.currentAmount)}`}
            color={g.color}
            dot
            selected={vaultId === g.id}
            onPress={() => setVaultId(g.id)}
          />
        ))}
      </ScrollView>
    </Field>
  );

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Transferir"
      subtitle="Os saldos são atualizados na hora"
    >
      <View style={sheetStyles.form}>
        <SegmentedControl
          options={KINDS}
          value={kind}
          onChange={setKind}
          accessibilityLabel="Tipo de movimentação"
        />
        <MoneyField label="Valor" cents={cents} onChangeCents={setCents} />

        {kind === 'vault_to_bank' ? vaultChips('Resgatar de') : null}
        <AccountChips
          label={kind === 'vault_to_bank' ? 'Entra em' : 'Sai de'}
          accounts={activeAccounts}
          value={accountId}
          onChange={setAccountId}
          showBalance
          isPrivacyMode={isPrivacyMode}
        />
        {kind === 'bank_to_bank' ? (
          <AccountChips
            label="Entra em"
            accounts={activeAccounts}
            value={destAccount?.id}
            onChange={setDestAccountId}
            excludeId={accountId}
            showBalance
            isPrivacyMode={isPrivacyMode}
          />
        ) : null}
        {kind === 'bank_to_vault' ? vaultChips('Guardar em') : null}

        <TextField
          label="Observação (opcional)"
          value={note}
          onChangeText={setNote}
          maxLength={80}
        />
        <Button
          label={
            kind === 'bank_to_vault' ? 'Guardar' : kind === 'vault_to_bank' ? 'Resgatar' : 'Transferir'
          }
          icon="swap-horizontal"
          size="lg"
          fullWidth
          loading={saving}
          disabled={cents <= 0}
          onPress={() => void handleConfirm()}
        />
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  chips: {
    gap: spacing[4],
    paddingRight: spacing[4],
  },
});
