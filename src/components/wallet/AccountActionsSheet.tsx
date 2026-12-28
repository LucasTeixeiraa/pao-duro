import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Account } from '../../types';
import { SettingsRow } from '../settings/SettingsRow';
import { Card, ModalSheet, MoneyText } from '../ui';
import { ACCOUNT_TYPE_LABELS } from './AccountFormSheet';

interface AccountActionsSheetProps {
  visible: boolean;
  account: Account | null;
  isPrivacyMode: boolean;
  onClose: () => void;
  onStatement: (account: Account) => void;
  onTransfer: (account: Account) => void;
  onAdjust: (account: Account) => void;
  onEdit: (account: Account) => void;
}

/** O que dá para fazer com uma conta, ao tocar nela na Carteira. */
export const AccountActionsSheet: React.FC<AccountActionsSheetProps> = ({
  visible,
  account,
  isPrivacyMode,
  onClose,
  onStatement,
  onTransfer,
  onAdjust,
  onEdit,
}) => {
  if (!account) return null;
  const run = (action: (account: Account) => void) => () => {
    onClose();
    action(account);
  };
  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={account.name}
      subtitle={ACCOUNT_TYPE_LABELS[account.type]}
    >
      <View style={styles.content}>
        <MoneyText
          value={account.balance}
          privacy={isPrivacyMode}
          style={[styles.balance, account.balance < 0 && { color: colors.expense }]}
        />
        <Card variant="default" padding="none">
          <SettingsRow
            icon="receipt-outline"
            color={colors.secondary}
            label="Ver lançamentos"
            description="O Extrato só desta conta"
            onPress={run(onStatement)}
            divider
          />
          <SettingsRow
            icon="swap-horizontal"
            color={colors.primary}
            label="Transferir"
            description="Para outra conta ou caixinha"
            onPress={run(onTransfer)}
            divider
          />
          <SettingsRow
            icon="create-outline"
            color={colors.warning}
            label="Ajustar saldo"
            description="Quando não bate com o do banco"
            onPress={run(onAdjust)}
            divider
          />
          <SettingsRow
            icon="pencil"
            color={colors.textSecondary}
            label="Editar conta"
            description="Nome, tipo, cor ou excluir"
            onPress={run(onEdit)}
          />
        </Card>
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  content: { gap: spacing[6], paddingBottom: spacing[6] },
  balance: { ...typography.monetary.hero, color: colors.textPrimary },
});
