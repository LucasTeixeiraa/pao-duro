import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFinancial } from '../../context/FinancialContext';
import { useOpenSnapshot } from '../../hooks/useOpenSnapshot';
import { usePartnerName } from '../../hooks/usePartnerName';
import { EditTransactionForm, useEditTransactionForm } from '../../hooks/useEditTransactionForm';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Transaction } from '../../types';
import { formatDateTimeBR, formatPeriodShortBR } from '../../utils/formatters';
import { CategoryPickerContent } from '../categories/CategoryPickerContent';
import { HouseExpenseToggle } from '../couple/HouseExpenseToggle';
import { DateTimePickerModal } from '../DateTimePickerModal';
import { OptionPickerContent, PickerOption } from '../OptionPickerModal';
import { describePaymentAccount } from '../payment/paymentLabels';
import { ReceiptAttachmentBox } from '../ReceiptAttachmentBox';
import { TagSelector } from '../TagSelector';
import { Button, Card, FieldRow, ModalSheet, MoneyField, SegmentedControl, Switch, TextField } from '../ui';
import { LockedFields, TransactionLockBanner } from './TransactionLock';

interface EditTransactionModalProps {
  visible: boolean;
  transaction: Transaction | null;
  onClose: () => void;
  /** A exclusão (com confirmação) fica com quem abriu o modal */
  onRequestDelete?: (transaction: Transaction) => void;
}

/** Edição de um lançamento; cada abertura começa um formulário novo. */
export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  visible,
  transaction,
  onClose,
  onRequestDelete,
}) => {
  const shown = useOpenSnapshot(transaction, visible);
  if (!shown.value) return null;
  return (
    <EditTransactionSheet
      key={shown.seq}
      visible={shown.open}
      transaction={shown.value}
      onClose={onClose}
      onRequestDelete={onRequestDelete}
    />
  );
};

/** A folha troca de conteúdo em vez de abrir outra por cima. */
type Step = 'form' | 'category' | 'payment' | 'account' | 'destination' | 'card' | 'event';

const STEP_TITLES: Record<Exclude<Step, 'form'>, string> = {
  category: 'Categoria',
  payment: 'Forma de pagamento',
  account: 'Conta',
  destination: 'Conta de destino',
  card: 'Cartão de crédito',
  event: 'Viagem ou evento',
};

const TYPES = [
  { key: 'despesa_variavel', label: 'Variável' },
  { key: 'despesa_fixa', label: 'Fixa' },
  { key: 'receita', label: 'Receita' },
] as const;

const NO_ACCOUNT: PickerOption = {
  value: '',
  label: 'Sem conta',
  subtitle: 'Não mexe no saldo de nenhuma conta',
  icon: 'remove-circle-outline',
  iconFamily: 'ionicons',
  color: colors.textMuted,
};

const EditTransactionSheet: React.FC<{
  visible: boolean;
  transaction: Transaction;
  onClose: () => void;
  onRequestDelete?: (transaction: Transaction) => void;
}> = ({ visible, transaction, onClose, onRequestDelete }) => {
  const { tags, addTag, isPrivacyMode } = useFinancial();
  const form = useEditTransactionForm(transaction, onClose);
  const [step, setStep] = useState<Step>('form');
  const [dateOpen, setDateOpen] = useState(false);

  if (step !== 'form') {
    return (
      <ModalSheet
        visible={visible}
        onClose={onClose}
        onBack={() => setStep('form')}
        title={STEP_TITLES[step]}
        subtitle={form.title}
        tall={step === 'category'}
        scrollable={false}
        contentStyle={styles.picker}
      >
        <StepContent step={step} form={form} onDone={() => setStep('form')} />
      </ModalSheet>
    );
  }

  const accountLabel = form.isTransfer
    ? transaction.transferType === 'vault_to_bank'
      ? 'Conta que recebe o resgate'
      : 'Conta de origem'
    : form.isIncome
    ? 'Entra na conta'
    : 'Sai da conta';

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Editar lançamento"
      footer={
        <>
          {onRequestDelete ? (
            <Button label="Excluir" icon="trash-outline" variant="ghostDanger" onPress={() => onRequestDelete(transaction)} />
          ) : null}
          <View style={styles.flex}>
            <Button
              label="Salvar alterações"
              icon="checkmark"
              fullWidth
              loading={form.saving}
              disabled={!form.canSave}
              onPress={form.save}
            />
          </View>
        </>
      }
    >
      <View style={styles.content}>
        {form.lock ? <TransactionLockBanner lock={form.lock} /> : null}

        <LockedFields locked={form.isLocked}>
          <View style={styles.block}>
            {!form.isMovement ? (
              <SegmentedControl
                options={TYPES}
                value={form.classification as (typeof TYPES)[number]['key']}
                onChange={form.changeType}
                accessibilityLabel="Tipo do lançamento"
              />
            ) : null}
            <MoneyField
              label="Valor"
              cents={form.cents}
              onChangeCents={form.setCents}
              concealed={isPrivacyMode}
            />
          </View>
        </LockedFields>

        <TextField
          label="Descrição"
          value={form.title}
          onChangeText={form.setTitle}
          placeholder="Ex.: Almoço, mercado"
          maxLength={80}
        />

        {!form.isMovement ? (
          <Card variant="default" padding="none">
            <FieldRow
              label="Categoria"
              value={[form.category?.name, form.subcategory].filter(Boolean).join(' · ')}
              placeholder="Escolher"
              icon={form.category?.icon ?? 'category'}
              iconFamily="material"
              color={form.category?.color}
              onPress={() => setStep('category')}
              divider={form.events.length > 0 && !form.isIncome}
            />
            {form.events.length > 0 && !form.isIncome ? (
              <FieldRow
                label="Viagem ou evento"
                value={form.event?.name}
                placeholder="Nenhum"
                icon="airplane-outline"
                color={form.event?.color ?? colors.textMuted}
                onPress={() => setStep('event')}
              />
            ) : null}
          </Card>
        ) : null}

        <LockedFields locked={form.isLocked}>
          <Card variant="default" padding="none">
            {!form.isMovement ? (
              <FieldRow
                label="Forma de pagamento"
                value={form.paymentMethod?.name ?? transaction.paymentMethodName}
                placeholder="Escolher (opcional)"
                icon={form.paymentMethod?.icon ?? 'card-outline'}
                color={form.paymentMethod?.color}
                onPress={() => setStep('payment')}
                divider
              />
            ) : null}
            {form.paidFromHouse ? (
              <FieldRow
                label="Sai da conta"
                value="Conta da casa"
                hint="Não mexe nas suas contas"
                icon="home-outline"
                color={colors.coupleLight}
                divider
              />
            ) : form.isCredit ? (
              <FieldRow
                label="Entra na fatura do cartão"
                value={form.card?.name}
                placeholder="Escolher o cartão"
                icon="card-outline"
                color={form.card?.color}
                onPress={() => setStep('card')}
                divider
              />
            ) : (
              <FieldRow
                label={accountLabel}
                value={form.account?.name}
                placeholder="Sem conta (não mexe em saldo)"
                icon="wallet-outline"
                color={form.account?.color ?? colors.textMuted}
                onPress={() => setStep('account')}
                divider
              />
            )}
            {form.isTransfer && transaction.transferType === 'bank_to_bank' ? (
              <FieldRow
                label="Conta de destino"
                value={form.destination?.name}
                placeholder="Escolher a conta"
                icon="arrow-forward-circle-outline"
                color={form.destination?.color ?? colors.textMuted}
                onPress={() => setStep('destination')}
                divider
              />
            ) : null}
            <FieldRow
              label="Data e hora"
              value={formatDateTimeBR(form.dateTime)}
              icon="calendar-outline"
              onPress={() => setDateOpen(true)}
            />
          </Card>
        </LockedFields>

        {form.canSplit ? (
          <LockedFields locked={form.isLocked}>
            {form.isHouseItem ? (
              <HouseExpenseToggle
                value={form.isShared}
                onChange={form.setIsShared}
                funding={form.houseFunding}
                onChangeFunding={form.setHouseFunding}
              />
            ) : (
              <SplitRow form={form} />
            )}
          </LockedFields>
        ) : null}

        <TagSelector availableTags={tags} selectedTags={form.tags} onToggleTag={form.toggleTag} onCreateTag={addTag} />
        <ReceiptAttachmentBox receiptUri={form.receiptUri} onChangeReceipt={form.setReceiptUri} inlinePreview />
      </View>

      <DateTimePickerModal
        visible={dateOpen}
        initialDateTime={form.dateTime}
        onClose={() => setDateOpen(false)}
        onConfirm={form.setDateTime}
      />
    </ModalSheet>
  );
};

const NO_EVENT: PickerOption = {
  value: '',
  label: 'Nenhum',
  subtitle: 'Conta só no mês',
  icon: 'remove-circle-outline',
  iconFamily: 'ionicons',
  color: colors.textMuted,
};

/** Dividir com a outra pessoa, com o mesmo texto do Lançar. */
const SplitRow: React.FC<{ form: EditTransactionForm }> = ({ form }) => {
  const partnerName = usePartnerName();
  return (
    <Card variant={form.isShared ? 'highlight' : 'default'} accent={colors.couple} padding="md">
      <View style={styles.splitRow}>
        <View style={styles.splitIcon}>
          <Ionicons name="people" size={layout.iconMd} color={colors.coupleLight} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.splitTitle}>Dividir esta despesa</Text>
          <Text style={styles.splitHint}>
            {form.isShared ? `Entra no acerto com ${partnerName}` : 'Só sua: não entra no acerto do casal'}
          </Text>
        </View>
        <Switch
          value={form.isShared}
          onValueChange={form.setIsShared}
          trackColor={{ false: colors.border, true: colors.coupleDark }}
          thumbColor={form.isShared ? colors.coupleLight : colors.textMuted}
          accessibilityLabel={`Dividir esta despesa com ${partnerName}`}
        />
      </View>
    </Card>
  );
};

/** Lista de escolha de cada passo; escolher volta ao formulário. */
const StepContent: React.FC<{ step: Exclude<Step, 'form'>; form: EditTransactionForm; onDone: () => void }> = ({
  step,
  form,
  onDone,
}) => {
  const { paymentMethods, accounts, activeAccounts, activeCards, events, isIncome, isMovement } = form;
  const options = useMemo<PickerOption[]>(() => {
    if (step === 'payment') {
      return paymentMethods.map((pm) => ({
        value: pm.id,
        label: pm.name,
        subtitle: describePaymentAccount(pm, accounts, isIncome),
        icon: pm.icon,
        iconFamily: 'ionicons',
        color: pm.color,
        badgeText: pm.isFavorite ? 'Preferida' : undefined,
      }));
    }
    if (step === 'card') {
      return activeCards.map((c) => ({
        value: c.id,
        label: c.name,
        subtitle: c.lastDigits ? `Final ${c.lastDigits}` : undefined,
        icon: 'card-outline',
        iconFamily: 'ionicons',
        color: c.color,
      }));
    }
    if (step === 'event') {
      return [
        NO_EVENT,
        ...events.map((e) => ({
          value: e.id,
          label: e.name,
          subtitle: formatPeriodShortBR(e.startDate, e.endDate),
          icon: 'airplane-outline',
          iconFamily: 'ionicons' as const,
          color: e.color,
        })),
      ];
    }
    const list = activeAccounts.map((a) => ({
      value: a.id,
      label: a.name,
      icon: 'wallet-outline',
      iconFamily: 'ionicons' as const,
      color: a.color,
    }));
    return step === 'account' && !isMovement ? [NO_ACCOUNT, ...list] : list;
  }, [step, paymentMethods, accounts, activeAccounts, activeCards, events, isIncome, isMovement]);

  if (step === 'category') {
    return (
      <CategoryPickerContent
        categories={form.typeCategories}
        selected={{ categoryId: form.category?.id, subcategory: form.subcategory }}
        onSelect={(choice) => {
          form.selectCategory(choice.categoryId, choice.subcategory);
          onDone();
        }}
      />
    );
  }
  const selected = {
    payment: form.paymentMethod?.id,
    account: form.account?.id ?? '',
    destination: form.destination?.id,
    card: form.card?.id,
    event: form.event?.id ?? '',
  }[step];
  return (
    <OptionPickerContent
      options={options}
      selectedValue={selected}
      onSelect={(opt) => {
        if (step === 'payment') form.selectPaymentMethod(opt.value);
        else if (step === 'account') form.setAccountId(opt.value || undefined);
        else if (step === 'destination') form.setDestinationId(opt.value);
        else if (step === 'event') form.setEventId(opt.value || undefined);
        else form.setCardId(opt.value);
        onDone();
      }}
    />
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: spacing[7] },
  block: { gap: spacing[7] },
  picker: { paddingHorizontal: spacing[8], paddingTop: spacing[6], paddingBottom: 0 },
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[6] },
  splitIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(colors.couple, 0.16),
  },
  splitTitle: { ...typography.text.cardTitle, color: colors.textPrimary },
  splitHint: { ...typography.text.caption, color: colors.textSecondary },
});
