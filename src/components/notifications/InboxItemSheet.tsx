import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { maskAmountsInText } from '../../utils/formatters';
import { INSTITUTION_LABELS } from '../../domain/notifications/institutions';
import { InboxItemState } from '../../domain/notifications/inboxView';
import type { InboxItem } from '../../domain/notifications/types';
import { colors, withAlpha } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { isExpenseClassification } from '../../utils/classification';
import { fromCents } from '../../utils/currencyMath';
import { isCreditMethodName } from '../../utils/billing';
import { CategoryPickerContent } from '../categories/CategoryPickerContent';
import { HouseExpenseToggle } from '../couple/HouseExpenseToggle';
import { OptionPickerContent, PickerOption } from '../OptionPickerModal';
import { describePaymentAccount } from '../payment/paymentLabels';
import { Button, Card, FieldRow, ModalSheet, MoneyText } from '../ui';
import { formatOccurredAt } from './InboxItemRow';

/** A folha troca de conteúdo em vez de abrir outra por cima (que ficava espremida no meio dela). */
type Step = 'detail' | 'category' | 'payment' | 'link';

interface InboxItemSheetProps {
  visible: boolean;
  item: InboxItem | null;
  state: InboxItemState | null;
  onClose: () => void;
  onSetCategory: (id: string, categoryId: string, subcategory: string | null) => Promise<void>;
  onSetLink: (id: string, link: { accountId: string } | { creditCardId: string }) => Promise<void>;
  onSetPaymentMethod: (id: string, paymentMethodId: string) => Promise<void>;
  /** Casal com uma renda só: gasto da casa ou só meu */
  onSetShared: (id: string, shared: boolean) => Promise<void>;
  /** Lança só este item (`reviewed` quando ele pedia revisão). */
  onApprove: (item: InboxItem) => Promise<void>;
  onDismiss: (item: InboxItem) => void;
}

const MANUAL_HINT: Record<string, string> = {
  transferencia_propria:
    'Dinheiro guardado ou resgatado de uma caixinha não é gasto. Registre a transferência na Carteira e tire o aviso da fila.',
  pagamento_fatura:
    'Pagamento de fatura não é gasto novo: as compras já estão no cartão. Registre o pagamento na Carteira e tire o aviso da fila.',
};

/** Detalhe de um item da fila: conferir, completar e lançar (ou tirar da fila). */
export const InboxItemSheet: React.FC<InboxItemSheetProps> = ({
  visible,
  item,
  state,
  onClose,
  onSetCategory,
  onSetLink,
  onSetPaymentMethod,
  onSetShared,
  onApprove,
  onDismiss,
}) => {
  const { categories, accounts, creditCards, paymentMethods, isPrivacyMode, isSingleIncome } = useFinancial();
  // Sem categoria é o que falta em quase todo aviso novo: a folha já abre na escolha
  const [step, setStep] = useState<Step>(state === 'sem_categoria' ? 'category' : 'detail');
  const [error, setError] = useState<string | null>(null);
  const isIncome = item?.intent === 'entrada';
  const category = categories.find((c) => c.id === item?.categoryId);

  const usableCategories = useMemo(
    () =>
      categories.filter((c) => (isIncome ? c.classification === 'receita' : isExpenseClassification(c.classification))),
    [categories, isIncome]
  );
  const paymentOptions = useMemo<PickerOption[]>(
    () =>
      paymentMethods
        .filter((m) => !isIncome || !isCreditMethodName(m.name))
        .map((m) => ({
          value: m.id,
          label: m.name,
          subtitle: describePaymentAccount(m, accounts, isIncome),
          icon: m.icon,
          iconFamily: 'ionicons',
          color: m.color,
        })),
    [paymentMethods, accounts, isIncome]
  );
  const linkOptions = useMemo<PickerOption[]>(
    () => [
      ...accounts
        .filter((a) => a.isActive)
        .map((a) => ({ value: `acc:${a.id}`, label: a.name, subtitle: 'Conta', icon: 'wallet-outline', iconFamily: 'ionicons' as const, color: a.color })),
      ...(isIncome
        ? []
        : creditCards
            .filter((c) => c.isActive)
            .map((c) => ({
              value: `card:${c.id}`,
              label: c.name,
              subtitle: c.lastDigits ? `Cartão final ${c.lastDigits}` : 'Cartão de crédito',
              icon: 'card-outline',
              iconFamily: 'ionicons' as const,
              color: c.color,
            }))),
    ],
    [accounts, creditCards, isIncome]
  );

  if (!item || !state) {
    return <ModalSheet visible={visible} onClose={onClose} title="Notificação"><View /></ModalSheet>;
  }

  const linkValue = item.creditCardId ? `card:${item.creditCardId}` : item.accountId ? `acc:${item.accountId}` : null;
  const linkLabel = linkOptions.find((o) => o.value === linkValue)?.label;

  const backToDetail = () => setStep('detail');
  /** Grava a escolha e volta ao resumo; o erro aparece lá. */
  const run = async (action: () => Promise<void>) => {
    setError(null);
    backToDetail();
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    }
  };

  const selectLink = (opt: PickerOption) => {
    const [kind, id] = opt.value.split(':');
    void run(() => onSetLink(item.id, kind === 'card' ? { creditCardId: id } : { accountId: id }));
  };

  const canApprove = state === 'pronto' || state === 'revisar';

  const paymentMethod = paymentMethods.find((m) => m.id === item.paymentMethodId);
  const linkTitle = isIncome ? 'Conta que recebeu' : 'Conta ou cartão';
  const merchant = item.merchant || INSTITUTION_LABELS[item.institution];

  if (step !== 'detail') {
    const titles = { category: 'Categoria', payment: 'Forma de pagamento', link: linkTitle };
    return (
      <ModalSheet
        visible={visible}
        onClose={onClose}
        onBack={backToDetail}
        title={titles[step]}
        subtitle={merchant}
        tall={step === 'category'}
        scrollable={false}
        contentStyle={styles.picker}
      >
        {step === 'category' ? (
          <CategoryPickerContent
            categories={usableCategories}
            selected={{ categoryId: item.categoryId, subcategory: item.subcategory }}
            onSelect={(c) => void run(() => onSetCategory(item.id, c.categoryId, c.subcategory))}
          />
        ) : step === 'payment' ? (
          <OptionPickerContent
            options={paymentOptions}
            selectedValue={item.paymentMethodId}
            searchPlaceholder="Buscar forma de pagamento"
            onSelect={(opt) => void run(() => onSetPaymentMethod(item.id, opt.value))}
          />
        ) : (
          <OptionPickerContent
            options={linkOptions}
            selectedValue={linkValue}
            searchPlaceholder="Buscar conta ou cartão"
            onSelect={selectLink}
          />
        )}
      </ModalSheet>
    );
  }

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={merchant}
      subtitle={`${INSTITUTION_LABELS[item.institution]} · ${formatOccurredAt(item.occurredAt)}`}
    >
      <View style={styles.content}>
        <MoneyText
          value={fromCents(item.amountCents)}
          variant="title"
          prefix={isIncome ? '+ ' : ''}
          color={isIncome ? colors.income : colors.textPrimary}
        />

        {item.duplicateOfTxId ? (
          <Text style={[styles.notice, styles.warning]}>
            Já existe um lançamento com o mesmo valor nesta data. Confira no Extrato antes de lançar de novo.
          </Text>
        ) : null}

        {state === 'manual' ? (
          <Text style={styles.notice}>{MANUAL_HINT[item.intent]}</Text>
        ) : (
          <Card variant="default" padding="none">
            <FieldRow
              label="Categoria"
              value={category && item.subcategory ? `${category.name} · ${item.subcategory}` : category?.name}
              placeholder="Escolher"
              icon={category?.icon ?? 'category'}
              iconFamily="material"
              color={category?.color}
              onPress={() => setStep('category')}
              divider
            />
            <FieldRow
              label="Forma de pagamento"
              value={paymentMethod?.name}
              placeholder="Escolher (opcional)"
              icon={paymentMethod?.icon ?? 'card-outline'}
              color={paymentMethod?.color}
              onPress={() => setStep('payment')}
              divider
            />
            <FieldRow
              label={linkTitle}
              value={linkLabel}
              placeholder="Escolher"
              icon={item.creditCardId ? 'credit-card' : 'account-balance-wallet'}
              iconFamily="material"
              onPress={() => setStep('link')}
            />
          </Card>
        )}

        {isSingleIncome && !isIncome && state !== 'manual' ? (
          <HouseExpenseToggle value={item.isShared} onChange={(next) => void run(() => onSetShared(item.id, next))} />
        ) : null}

        {state === 'revisar' ? (
          <Text style={[styles.notice, styles.couple]}>
            Este gasto entra dividido com o casal pela regra de divisão da categoria. Confira antes de lançar.
          </Text>
        ) : null}

        <Text style={styles.raw} numberOfLines={4}>
          {maskAmountsInText(item.rawText, isPrivacyMode)}
        </Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.actions}>
          {canApprove ? (
            <Button
              label={state === 'revisar' ? 'Conferi, lançar' : 'Lançar'}
              icon="checkmark"
              fullWidth
              onPress={() => run(() => onApprove(item))}
            />
          ) : null}
          <Button label="Tirar da fila" icon="close" variant="secondary" fullWidth onPress={() => onDismiss(item)} />
        </View>
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  content: {
    gap: spacing[7],
  },
  picker: {
    paddingHorizontal: spacing[8],
    paddingTop: spacing[6],
    paddingBottom: 0,
  },
  notice: {
    ...typography.text.caption,
    color: colors.textSecondary,
    padding: spacing[6],
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSubtle,
  },
  warning: {
    color: colors.warning,
    backgroundColor: withAlpha(colors.warning, 0.1),
  },
  couple: {
    color: colors.coupleLight,
    backgroundColor: withAlpha(colors.couple, 0.12),
  },
  raw: {
    ...typography.text.caption,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
  error: {
    ...typography.text.caption,
    color: colors.expense,
  },
  actions: {
    gap: spacing[4],
  },
});
