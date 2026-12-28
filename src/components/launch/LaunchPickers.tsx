import React, { useMemo } from 'react';
import { LaunchForm } from '../../hooks/useLaunchForm';
import { colors } from '../../theme/colors';
import { Account, PaymentMethod } from '../../types';
import { describePaymentAccount } from '../payment/paymentLabels';
import { formatCurrency, maskValue } from '../../utils/formatters';
import { OptionPickerModal, PickerOption } from '../OptionPickerModal';

export type LaunchPicker =
  | 'category'
  | 'subcategory'
  | 'payment'
  | 'account'
  | 'card'
  | 'origin'
  | 'destAccount'
  | 'vault'
  | null;

interface LaunchPickersProps {
  form: LaunchForm;
  active: LaunchPicker;
  onClose: () => void;
  accounts: Account[];
  paymentMethods: PaymentMethod[];
  vaults: { id: string; name: string; color: string; currentAmount: number }[];
  isPrivacyMode: boolean;
}

const accountIcon = (type: Account['type']): string =>
  type === 'cash' ? 'cash-outline' : type === 'voucher' ? 'restaurant-outline' : 'business-outline';

/** Todas as folhas de seleção da tela Lançar (uma aberta por vez). */
export const LaunchPickers: React.FC<LaunchPickersProps> = ({
  form,
  active,
  onClose,
  accounts,
  paymentMethods,
  vaults,
  isPrivacyMode,
}) => {
  const { filteredCategories, activeCategory, activeCards, transferAccount } = form;

  const categoryOptions = useMemo<PickerOption[]>(
    () =>
      filteredCategories.map((cat) => ({
        value: cat.id,
        label: cat.name,
        subtitle:
          cat.subcategories.length > 0
            ? `${cat.subcategories.length} ${cat.subcategories.length === 1 ? 'subcategoria' : 'subcategorias'}`
            : undefined,
        icon: cat.icon,
        iconFamily: 'material',
        color: cat.color,
      })),
    [filteredCategories]
  );
  const subcategoryOptions = useMemo<PickerOption[]>(
    () =>
      (activeCategory?.subcategories ?? []).map((sub, index) => ({
        value: sub,
        label: sub,
        icon: activeCategory?.icon ?? 'label',
        iconFamily: 'material',
        color: activeCategory?.color ?? colors.primaryLight,
        badgeText: index === 0 ? 'Padrão' : undefined,
      })),
    [activeCategory]
  );
  const paymentOptions = useMemo<PickerOption[]>(
    () =>
      paymentMethods.map((pm) => ({
        value: pm.id,
        label: pm.name,
        subtitle: describePaymentAccount(pm, accounts, form.isIncome),
        icon: pm.icon,
        iconFamily: 'ionicons',
        color: pm.color,
        badgeText: pm.isFavorite ? 'Preferida' : undefined,
      })),
    [paymentMethods, accounts, form.isIncome]
  );
  const accountOptions = useMemo<PickerOption[]>(
    () =>
      accounts.map((acc) => ({
        value: acc.id,
        label: acc.name,
        subtitle: `Saldo ${maskValue(formatCurrency(acc.balance), isPrivacyMode)}`,
        icon: accountIcon(acc.type),
        iconFamily: 'ionicons',
        color: acc.color,
      })),
    [accounts, isPrivacyMode]
  );
  const destAccountOptions = useMemo(
    () => accountOptions.filter((opt) => opt.value !== transferAccount?.id),
    [accountOptions, transferAccount]
  );
  const cardOptions = useMemo<PickerOption[]>(
    () =>
      activeCards.map((card) => ({
        value: card.id,
        label: card.name,
        subtitle: `Fecha dia ${card.closingDay} · vence dia ${card.dueDay}`,
        icon: 'card-outline',
        iconFamily: 'ionicons',
        color: card.color,
      })),
    [activeCards]
  );
  const vaultOptions = useMemo<PickerOption[]>(
    () =>
      vaults.map((vault) => ({
        value: vault.id,
        label: vault.name,
        subtitle: `Guardado ${maskValue(formatCurrency(vault.currentAmount), isPrivacyMode)}`,
        icon: 'cube-outline',
        iconFamily: 'ionicons',
        color: vault.color,
      })),
    [vaults, isPrivacyMode]
  );

  return (
    <>
      <OptionPickerModal
        visible={active === 'category'}
        onClose={onClose}
        title="Categoria"
        subtitle={
          form.isIncome
            ? 'Categorias de receita'
            : form.isFixed
            ? 'Categorias de despesa fixa'
            : 'Categorias de despesa'
        }
        options={categoryOptions}
        selectedValue={activeCategory?.id}
        searchable={categoryOptions.length > 6}
        searchPlaceholder="Buscar categoria"
        onSelect={(opt) => {
          const cat = filteredCategories.find((c) => c.id === opt.value);
          if (cat) form.selectCategory(cat);
        }}
      />
      <OptionPickerModal
        visible={active === 'subcategory'}
        onClose={onClose}
        title="Subcategoria"
        subtitle={activeCategory?.name}
        options={subcategoryOptions}
        selectedValue={form.activeSubcategory}
        searchable={subcategoryOptions.length > 6}
        searchPlaceholder="Buscar subcategoria"
        onSelect={(opt) => form.setSelectedSubcategory(opt.value)}
      />
      <OptionPickerModal
        visible={active === 'payment'}
        onClose={onClose}
        title="Forma de pagamento"
        subtitle={form.isIncome ? 'Como você recebeu' : 'Como você pagou'}
        options={paymentOptions}
        selectedValue={form.activePaymentMethod?.id}
        searchable={paymentOptions.length > 6}
        searchPlaceholder="Buscar forma de pagamento"
        onSelect={(opt) => form.selectPaymentMethod(opt.value)}
      />
      <OptionPickerModal
        visible={active === 'account'}
        onClose={onClose}
        title="Conta"
        subtitle={form.isIncome ? 'Onde o dinheiro entra' : 'De onde o dinheiro sai'}
        options={accountOptions}
        selectedValue={form.activeAccount?.id}
        onSelect={(opt) => form.setSelectedAccountId(opt.value)}
      />
      <OptionPickerModal
        visible={active === 'card'}
        onClose={onClose}
        title="Cartão de crédito"
        subtitle="A compra entra na fatura deste cartão"
        options={cardOptions}
        selectedValue={form.activeCard?.id}
        onSelect={(opt) => form.setSelectedCardId(opt.value)}
      />
      <OptionPickerModal
        visible={active === 'origin'}
        onClose={onClose}
        title="Conta"
        subtitle={
          form.transferKind === 'vault_to_bank'
            ? 'Para onde o resgate vai'
            : 'De onde o valor sai'
        }
        options={accountOptions}
        selectedValue={transferAccount?.id}
        onSelect={(opt) => form.setTransferOriginId(opt.value)}
      />
      <OptionPickerModal
        visible={active === 'destAccount'}
        onClose={onClose}
        title="Conta de destino"
        subtitle="Para onde o valor vai"
        options={destAccountOptions}
        selectedValue={form.transferDestAccount?.id}
        onSelect={(opt) => form.setTransferDestAccountId(opt.value)}
      />
      <OptionPickerModal
        visible={active === 'vault'}
        onClose={onClose}
        title="Caixinha"
        subtitle={
          form.transferKind === 'vault_to_bank' ? 'De onde resgatar' : 'Onde guardar'
        }
        options={vaultOptions}
        selectedValue={form.transferVault?.id}
        onSelect={(opt) => form.setTransferVaultId(opt.value)}
      />
    </>
  );
};
