import React from 'react';
import { LaunchForm } from '../../hooks/useLaunchForm';
import { usePartnerName } from '../../hooks/usePartnerName';
import { colors } from '../../theme/colors';
import { formatCurrency, maskValue } from '../../utils/formatters';
import { Card, FieldRow } from '../ui';
import { ACCOUNT_SOURCE_HINT } from './launchLabels';
import { LaunchPicker } from './LaunchPickers';

interface LaunchFieldsProps {
  form: LaunchForm;
  isPrivacyMode: boolean;
  onOpenPicker: (picker: LaunchPicker) => void;
}

/** Categoria, forma de pagamento e de onde o dinheiro sai (conta, cartão ou conta da casa). */
export const LaunchFields: React.FC<LaunchFieldsProps> = ({ form, isPrivacyMode, onOpenPicker }) => {
  const partnerName = usePartnerName();
  const { activeCategory, activeSubcategory, activeAccount, activeCard, activePaymentMethod } = form;

  return (
    <Card variant="default" padding="none">
      <FieldRow
        label="Categoria"
        value={[activeCategory?.name, activeSubcategory].filter(Boolean).join(' · ')}
        placeholder="Nenhuma categoria deste tipo"
        icon={activeCategory?.icon ?? 'category'}
        iconFamily="material"
        color={activeCategory?.color}
        onPress={activeCategory ? () => onOpenPicker('category') : undefined}
        divider
      />
      <FieldRow
        label={form.isIncome ? 'Recebido por' : 'Forma de pagamento'}
        value={activePaymentMethod?.name}
        icon={activePaymentMethod?.icon ?? 'wallet-outline'}
        color={activePaymentMethod?.color}
        onPress={() => onOpenPicker('payment')}
        divider
      />
      {form.paidFromHouse ? (
        <FieldRow
          label="Sai da conta"
          value="Conta da casa"
          hint={`Fica com ${partnerName} · não mexe nas suas contas`}
          icon="home-outline"
          color={colors.coupleLight}
        />
      ) : form.isCreditPurchase ? (
        <FieldRow
          label="Cartão"
          value={activeCard?.name}
          hint="Entra na fatura · não mexe no saldo das contas"
          icon="card-outline"
          color={activeCard?.color ?? colors.secondary}
          onPress={form.activeCards.length > 1 ? () => onOpenPicker('card') : undefined}
        />
      ) : (
        <FieldRow
          label={form.isIncome ? 'Entra na conta' : 'Sai da conta'}
          value={activeAccount?.name}
          placeholder="Cadastre uma conta em Carteira"
          hint={
            activeAccount
              ? `${ACCOUNT_SOURCE_HINT[form.accountSource]}Saldo ${maskValue(formatCurrency(activeAccount.balance), isPrivacyMode)}`
              : undefined
          }
          icon="business-outline"
          color={activeAccount?.color ?? colors.secondary}
          onPress={activeAccount ? () => onOpenPicker('account') : undefined}
        />
      )}
    </Card>
  );
};
