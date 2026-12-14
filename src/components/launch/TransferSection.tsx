import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LaunchForm, TransferKind } from '../../hooks/useLaunchForm';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { formatCurrency, maskValue } from '../../utils/formatters';
import { Card, EmptyState, FieldRow, SegmentedControl } from '../ui';

const KINDS = [
  { key: 'bank_to_bank', label: 'Entre contas', icon: 'swap-horizontal' },
  { key: 'bank_to_vault', label: 'Guardar', icon: 'cube-outline' },
  { key: 'vault_to_bank', label: 'Resgatar', icon: 'exit-outline' },
] as const;

export type TransferPicker = 'origin' | 'destAccount' | 'vault';

interface TransferSectionProps {
  form: LaunchForm;
  isPrivacyMode: boolean;
  onOpenPicker: (picker: TransferPicker) => void;
}

/** Origem e destino de uma transferência: entre contas, guardar na caixinha ou resgatar dela. */
export const TransferSection: React.FC<TransferSectionProps> = ({
  form,
  isPrivacyMode,
  onOpenPicker,
}) => {
  const { transferKind, transferAccount, transferDestAccount, transferVault } = form;
  const money = (value: number) => maskValue(formatCurrency(value), isPrivacyMode);

  const accountRow = (label: string, divider: boolean) => (
    <FieldRow
      label={label}
      value={transferAccount?.name}
      placeholder="Selecionar conta"
      hint={transferAccount ? `Saldo ${money(transferAccount.balance)}` : undefined}
      icon="business-outline"
      color={transferAccount?.color ?? colors.secondary}
      onPress={() => onOpenPicker('origin')}
      divider={divider}
    />
  );
  const vaultRow = (label: string, divider: boolean) => (
    <FieldRow
      label={label}
      value={transferVault?.name}
      placeholder="Nenhuma caixinha criada"
      hint={transferVault ? `Guardado ${money(transferVault.currentAmount)}` : undefined}
      icon="cube-outline"
      color={transferVault?.color ?? colors.vault}
      onPress={transferVault ? () => onOpenPicker('vault') : undefined}
      divider={divider}
    />
  );

  return (
    <View style={styles.container}>
      <SegmentedControl
        options={KINDS}
        value={transferKind}
        onChange={(kind: TransferKind) => form.setTransferKind(kind)}
        accessibilityLabel="Tipo de transferência"
      />

      {!transferAccount ? (
        <Card variant="default">
          <EmptyState
            compact
            icon="wallet-outline"
            title="Nenhuma conta cadastrada"
            description="Cadastre uma conta em Carteira para transferir."
          />
        </Card>
      ) : (
        <Card variant="default" padding="none">
          {transferKind === 'bank_to_bank' ? (
            <>
              {accountRow('Sai de', true)}
              <FieldRow
                label="Entra em"
                value={transferDestAccount?.name}
                placeholder="Cadastre outra conta em Carteira"
                hint={transferDestAccount ? `Saldo ${money(transferDestAccount.balance)}` : undefined}
                icon="business-outline"
                color={transferDestAccount?.color ?? colors.secondary}
                onPress={transferDestAccount ? () => onOpenPicker('destAccount') : undefined}
              />
            </>
          ) : transferKind === 'bank_to_vault' ? (
            <>
              {accountRow('Sai de', true)}
              {vaultRow('Guarda em', false)}
            </>
          ) : (
            <>
              {vaultRow('Resgata de', true)}
              {accountRow('Entra em', false)}
            </>
          )}
        </Card>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing[6],
  },
});
