import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { swatches } from '../../theme/colors';
import { Account, AccountType } from '../../types';
import { Button, Chip, ColorSwatches, Field, ModalSheet, MoneyField, TextField } from '../ui';
import { errorMessage, sheetStyles } from './sheetStyles';
import { fromCents } from '../../utils/currencyMath';

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Conta corrente',
  voucher: 'Vale / benefício',
  cash: 'Dinheiro',
  investment: 'Investimento',
};

/** Tipo da conta para a segunda linha, ou undefined quando só repetiria o nome ("Dinheiro / Dinheiro"). */
export function accountTypeCaption(account: Pick<Account, 'name' | 'type'>): string | undefined {
  const label = ACCOUNT_TYPE_LABELS[account.type];
  return label.toLowerCase() === account.name.trim().toLowerCase() ? undefined : label;
}

export const accountTypeIcon = (type: AccountType) =>
  type === 'cash'
    ? 'cash-outline'
    : type === 'voucher'
    ? 'restaurant-outline'
    : type === 'investment'
    ? 'trending-up-outline'
    : 'business-outline';

interface AccountFormSheetProps {
  visible: boolean;
  /** Conta em edição; `null` cria uma nova */
  account: Account | null;
  onClose: () => void;
  /** Pede a exclusão da conta em edição (confirmada fora, no ConfirmActionModal) */
  onRequestDelete?: (account: Account) => void;
}

/** Criar ou editar uma conta. O saldo inicial só existe na criação; depois, use "Ajustar saldo". */
export const AccountFormSheet: React.FC<AccountFormSheetProps> = ({
  visible,
  account,
  onClose,
  onRequestDelete,
}) => {
  const { accounts, addAccount, updateAccount } = useFinancial();
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'checking');
  const [balanceCents, setBalanceCents] = useState(0);
  const [color, setColor] = useState<string>(account?.color ?? swatches[0]);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Falta o nome', 'Dê um nome para a conta (ex.: Nubank, Carteira).');
      return;
    }
    setSaving(true);
    try {
      if (account) {
        await updateAccount({ ...account, name: name.trim(), type, color, icon: accountTypeIcon(type) });
      } else {
        await addAccount({
          name: name.trim(),
          type,
          balance: fromCents(balanceCents),
          color,
          icon: accountTypeIcon(type),
          isFavorite: false,
          isActive: true,
          order: accounts.length,
        });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível salvar a conta', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={account ? 'Editar conta' : 'Nova conta'}
      subtitle={account ? account.name : 'Banco, vale, dinheiro ou investimento'}
    >
      <View style={sheetStyles.form}>
        <TextField
          label="Nome"
          value={name}
          onChangeText={setName}
          placeholder="Ex.: Nubank, Carteira"
          maxLength={40}
        />
        <Field label="Tipo">
          <View style={[sheetStyles.row, { flexWrap: 'wrap' }]}>
            {(Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[]).map((t) => (
              <Chip
                key={t}
                label={ACCOUNT_TYPE_LABELS[t]}
                icon={accountTypeIcon(t)}
                selected={type === t}
                onPress={() => setType(t)}
              />
            ))}
          </View>
        </Field>
        {!account ? (
          <MoneyField
            label="Saldo atual"
            hint="Quanto há nesta conta hoje. Pode ser negativo."
            cents={balanceCents}
            onChangeCents={setBalanceCents}
            allowNegative
          />
        ) : null}
        <ColorSwatches value={color} onChange={setColor} />
        <Button
          label={account ? 'Salvar alterações' : 'Criar conta'}
          icon="checkmark"
          size="lg"
          fullWidth
          loading={saving}
          onPress={() => void handleSave()}
        />
        {account && onRequestDelete ? (
          <Button
            label="Excluir conta"
            variant="ghost"
            icon="trash-outline"
            fullWidth
            disabled={saving}
            onPress={() => onRequestDelete(account)}
          />
        ) : null}
      </View>
    </ModalSheet>
  );
};
