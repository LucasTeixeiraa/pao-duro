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
import { OptionPickerModal, PickerOption } from '../OptionPickerModal';
import { Button, FieldRow, ModalSheet, MoneyText } from '../ui';
import { formatOccurredAt } from './InboxItemRow';

type Picker = 'category' | 'subcategory' | 'link' | null;

interface InboxItemSheetProps {
  visible: boolean;
  item: InboxItem | null;
  state: InboxItemState | null;
  onClose: () => void;
  onSetCategory: (id: string, categoryId: string, subcategory: string | null) => Promise<void>;
  onSetLink: (id: string, link: { accountId: string } | { creditCardId: string }) => Promise<void>;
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
  onApprove,
  onDismiss,
}) => {
  const { categories, accounts, creditCards, isPrivacyMode } = useFinancial();
  const [picker, setPicker] = useState<Picker>(null);
  const [error, setError] = useState<string | null>(null);
  const isIncome = item?.intent === 'entrada';
  const category = categories.find((c) => c.id === item?.categoryId);

  const categoryOptions = useMemo<PickerOption[]>(
    () =>
      categories
        .filter((c) => (isIncome ? c.classification === 'receita' : isExpenseClassification(c.classification)))
        .map((c) => ({ value: c.id, label: c.name, icon: c.icon, iconFamily: 'material', color: c.color })),
    [categories, isIncome]
  );
  const subcategoryOptions = useMemo<PickerOption[]>(
    () => [
      { value: '', label: 'Sem subcategoria' },
      ...(category?.subcategories ?? []).map((s) => ({ value: s, label: s })),
    ],
    [category]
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

  const run = async (action: () => Promise<void>) => {
    setError(null);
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

  return (
    <ModalSheet visible={visible} onClose={onClose} title={item.merchant || INSTITUTION_LABELS[item.institution]} subtitle={`${INSTITUTION_LABELS[item.institution]} · ${formatOccurredAt(item.occurredAt)}`}>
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
          <View>
            <FieldRow
              label="Categoria"
              value={category?.name}
              placeholder="Escolher"
              icon={category?.icon ?? 'category'}
              iconFamily="material"
              color={category?.color}
              onPress={() => setPicker('category')}
              divider
            />
            {category && category.subcategories.length > 0 ? (
              <FieldRow
                label="Subcategoria"
                value={item.subcategory ?? undefined}
                placeholder="Sem subcategoria"
                icon="list"
                iconFamily="material"
                onPress={() => setPicker('subcategory')}
                divider
              />
            ) : null}
            <FieldRow
              label={isIncome ? 'Conta que recebeu' : 'Conta ou cartão'}
              value={linkLabel}
              placeholder="Escolher"
              icon={item.creditCardId ? 'credit-card' : 'account-balance-wallet'}
              iconFamily="material"
              onPress={() => setPicker('link')}
            />
          </View>
        )}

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

      <OptionPickerModal
        inlineOverlay
        visible={picker === 'category'}
        onClose={() => setPicker(null)}
        title="Categoria"
        options={categoryOptions}
        selectedValue={item.categoryId}
        onSelect={(opt) => void run(() => onSetCategory(item.id, opt.value, null))}
      />
      <OptionPickerModal
        inlineOverlay
        visible={picker === 'subcategory'}
        onClose={() => setPicker(null)}
        title="Subcategoria"
        options={subcategoryOptions}
        selectedValue={item.subcategory ?? ''}
        onSelect={(opt) => void run(() => onSetCategory(item.id, item.categoryId as string, opt.value || null))}
      />
      <OptionPickerModal
        inlineOverlay
        visible={picker === 'link'}
        onClose={() => setPicker(null)}
        title={isIncome ? 'Conta que recebeu' : 'Conta ou cartão'}
        options={linkOptions}
        selectedValue={linkValue}
        onSelect={selectLink}
      />
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  content: {
    gap: spacing[7],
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
