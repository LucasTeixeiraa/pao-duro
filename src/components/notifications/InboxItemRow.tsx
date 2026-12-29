import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { INSTITUTION_LABELS } from '../../domain/notifications/institutions';
import { INBOX_STATE_LABELS, InboxItemState } from '../../domain/notifications/inboxView';
import type { InboxItem } from '../../domain/notifications/types';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { fromCents } from '../../utils/currencyMath';
import { formatDateBR, getLocalDateISO } from '../../utils/formatters';
import { MoneyText } from '../ui';

const pad = (n: number) => String(n).padStart(2, '0');
/** "14/12/2026 às 12:30" no fuso do aparelho. */
export const formatOccurredAt = (ms: number): string => {
  const d = new Date(ms);
  return formatDateBR(`${getLocalDateISO(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
};

const STATE_COLORS: Record<InboxItemState, string> = {
  pronto: colors.income,
  revisar: colors.couple,
  sem_categoria: colors.warning,
  sem_conta: colors.warning,
  manual: colors.textMuted,
};

interface InboxItemRowProps {
  item: InboxItem;
  state: InboxItemState;
  categoryName?: string;
  selected: boolean;
  onToggle: () => void;
  onOpen: () => void;
  divider?: boolean;
}

/** Uma notificação na fila: caixa de seleção (só prontos), estabelecimento, estado e valor. */
export const InboxItemRow: React.FC<InboxItemRowProps> = ({
  item,
  state,
  categoryName,
  selected,
  onToggle,
  onOpen,
  divider,
}) => {
  const selectable = state === 'pronto';
  const title = item.merchant || INSTITUTION_LABELS[item.institution];
  const isIncome = item.intent === 'entrada';
  return (
    <View style={[styles.row, divider && styles.divider]}>
      <Pressable
        onPress={onToggle}
        disabled={!selectable}
        hitSlop={4}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected, disabled: !selectable }}
        accessibilityLabel={`Selecionar ${title}`}
        style={styles.check}
      >
        <Ionicons
          name={selectable ? (selected ? 'checkbox' : 'square-outline') : 'ellipse-outline'}
          size={22}
          color={selectable ? (selected ? colors.primary : colors.textSecondary) : colors.textDisabled}
        />
      </Pressable>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${title}`}
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}
      >
        <View style={styles.flex}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.caption} numberOfLines={1}>
            {INSTITUTION_LABELS[item.institution]} · {formatOccurredAt(item.occurredAt)}
            {categoryName ? ` · ${categoryName}` : ''}
          </Text>
          <View style={styles.tags}>
            <Text style={[styles.state, { color: STATE_COLORS[state] }]}>{INBOX_STATE_LABELS[state]}</Text>
            {item.duplicateOfTxId ? <Text style={styles.duplicate}>· Parece já lançado</Text> : null}
          </View>
        </View>
        <MoneyText
          value={fromCents(item.amountCents)}
          variant="body"
          prefix={isIncome ? '+ ' : ''}
          color={isIncome ? colors.income : colors.textPrimary}
        />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  check: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -spacing[4],
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[5],
    paddingVertical: spacing[5],
    borderRadius: radius.sm,
  },
  pressed: {
    opacity: 0.7,
  },
  flex: {
    flex: 1,
    minWidth: 0,
    gap: spacing[1],
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  tags: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  state: {
    ...typography.text.caption,
    fontWeight: typography.weight.semibold,
  },
  duplicate: {
    ...typography.text.caption,
    color: colors.warning,
  },
});
