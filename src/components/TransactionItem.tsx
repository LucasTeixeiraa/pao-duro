import React, { useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as Haptics from 'expo-haptics';
import ReanimatedSwipeable, {
  SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useFinancial } from '../context/FinancialContext';
import { colors, withAlpha } from '../theme/colors';
import { layout, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { Transaction } from '../types';
import { canRepeatToday } from '../utils/classification';
import {
  formatCurrency,
  formatDateBR,
  formatPercentage,
  maskValue,
} from '../utils/formatters';
import { MoneyText } from './ui';

export type RowPosition = 'single' | 'first' | 'middle' | 'last';

/** Lugar da linha num bloco de `count` linhas seguidas. */
export function rowPosition(index: number, count: number): RowPosition {
  if (count === 1) return 'single';
  return index === 0 ? 'first' : index === count - 1 ? 'last' : 'middle';
}

export interface TransactionItemProps {
  transaction: Transaction;
  onPress?: (transaction: Transaction) => void;
  onEdit?: (transaction: Transaction) => void;
  onDelete?: (transaction: Transaction) => void;
  onDuplicateToday?: (transaction: Transaction) => void;
  /** Lista agrupada por dia: a data já está no cabeçalho e dá lugar à forma de pagamento */
  groupedByDay?: boolean;
  /** Lugar da linha no bloco do dia: as do meio não têm cantos nem espaço entre si */
  position?: RowPosition;
}

export const TransactionItem: React.FC<TransactionItemProps> = ({
  transaction,
  onPress: onPressProp,
  onEdit: onEditProp,
  onDelete,
  onDuplicateToday: onDuplicateProp,
  groupedByDay = false,
  position = 'single',
}) => {
  const { isPrivacyMode } = useFinancial();
  const swipeableRef = useRef<SwipeableMethods>(null);

  const isIncome = transaction.classification === 'receita';
  const isFixed = transaction.classification === 'despesa_fixa';
  const isInternalTransfer =
    transaction.classification === 'transferencia_interna';
  // Ajuste de saldo guarda o valor com sinal: positivo entrou, negativo saiu
  const isAdjustment = transaction.classification === 'ajuste_saldo';
  const isInvoicePayment = transaction.classification === 'pagamento_fatura';
  // Pagamento de fatura não se edita: tocar abre o "desfazer" (exclusão)
  const onEdit = isInvoicePayment ? undefined : onEditProp;
  // Repetir só despesa/receita comum: ajuste, transferência, acerto e parcela ficam de fora
  const onDuplicateToday = canRepeatToday(transaction) ? onDuplicateProp : undefined;
  const onPress = isInvoicePayment ? onDelete ?? onPressProp : onPressProp;

  const amountPrefix = isAdjustment
    ? transaction.amount >= 0
      ? '+'
      : '-'
    : isIncome
    ? '+'
    : isInternalTransfer
    ? '↔'
    : '-';
  const amountColor = isIncome
    ? colors.income
    : isInternalTransfer
    ? colors.secondary
    : isAdjustment || isInvoicePayment
    ? colors.textSecondary
    : colors.textPrimary;

  const formattedAmount = isPrivacyMode
    ? maskValue('', true)
    : `${amountPrefix} ${formatCurrency(Math.abs(transaction.amount))}`;

  const hasSwipeActions = Boolean(onEdit || onDelete || onDuplicateToday);

  const isShared = Boolean(transaction.isShared);
  const myWeight = transaction.customMyWeightPct ?? 50;

  const renderLeftActions = () => {
    if (!onDuplicateToday) return null;

    return (
      <View style={styles.leftActionsContainer}>
        <TouchableOpacity
          style={styles.duplicateActionBtn}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            swipeableRef.current?.close();
            onDuplicateToday(transaction);
          }}
          activeOpacity={0.8}
          accessibilityLabel="Repetir lançamento para hoje"
        >
          <Ionicons name="repeat" size={18} color={colors.onAccent} />
          <Text style={styles.actionBtnText}>Repetir hoje</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderRightActions = () => {
    if (!onEdit && !onDelete) return null;

    return (
      <View style={styles.rightActionsContainer}>
        {onEdit && (
          <TouchableOpacity
            style={styles.editActionBtn}
            onPress={() => {
              void Haptics.selectionAsync();
              swipeableRef.current?.close();
              onEdit(transaction);
            }}
            activeOpacity={0.8}
            accessibilityLabel="Editar lançamento"
          >
            <Ionicons name="pencil-outline" size={18} color={colors.onAccent} />
            <Text style={styles.actionBtnText}>Editar</Text>
          </TouchableOpacity>
        )}

        {onDelete && (
          <TouchableOpacity
            style={styles.deleteActionBtn}
            onPress={() => {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              swipeableRef.current?.close();
              onDelete(transaction);
            }}
            activeOpacity={0.8}
            accessibilityLabel={isInvoicePayment ? 'Desfazer pagamento da fatura' : 'Excluir lançamento'}
          >
            <Ionicons
              name={isInvoicePayment ? 'arrow-undo-outline' : 'trash-outline'}
              size={18}
              color={colors.onAccent}
            />
            <Text style={styles.actionBtnText}>{isInvoicePayment ? 'Desfazer' : 'Excluir'}</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const paymentName = transaction.paymentMethodName || '';
  const details = [transaction.categoryName, transaction.subcategory, isFixed ? 'fixa' : null]
    .filter(Boolean)
    .join(' · ');
  // Nas listas por dia, a segunda linha da direita diz como foi pago; nas outras, a data
  const sideNote = groupedByDay ? paymentName : formatDateBR(transaction.date);
  const joinsAbove = position === 'middle' || position === 'last';
  const joinsBelow = position === 'first' || position === 'middle';
  const shape = [joinsAbove && styles.joinAbove, joinsBelow && styles.joinBelow];

  const itemContent = (
    <TouchableOpacity
      style={[styles.container, ...shape]}
      activeOpacity={0.7}
      onPress={() => onPress && onPress(transaction)}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${transaction.title}, ${details}, ${formattedAmount}, em ${formatDateBR(transaction.date)}${paymentName ? `, ${paymentName}` : ''}`}
    >
      <View
        style={[
          styles.iconContainer,
          {
            backgroundColor: withAlpha(transaction.categoryColor || colors.primary, 0.13),
          },
        ]}
      >
        <MaterialIcons
          name={
            (transaction.categoryIcon as keyof typeof MaterialIcons.glyphMap) ||
            'receipt'
          }
          size={20}
          color={transaction.categoryColor || colors.primaryLight}
        />
      </View>

      <View style={styles.detailsContainer}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {transaction.title}
          </Text>
          {isShared ? (
            <View style={styles.sharedBadge}>
              <Ionicons name={transaction.houseFunding ? 'home' : 'people'} size={11} color={colors.coupleLight} />
              <Text style={styles.sharedBadgeText}>
                {transaction.houseFunding ? 'Casa' : formatPercentage(myWeight, 0)}
              </Text>
            </View>
          ) : null}
          {transaction.receiptUri ? (
            <Ionicons name="attach-outline" size={14} color={colors.secondary} accessibilityLabel="Com comprovante" />
          ) : null}
        </View>
        <Text style={styles.details} numberOfLines={1}>
          {details}
        </Text>
      </View>

      <View style={styles.amountContainer}>
        <MoneyText
          value={Math.abs(transaction.amount)}
          prefix={`${amountPrefix} `}
          privacy={isPrivacyMode}
          style={[styles.amount, { color: amountColor }]}
          numberOfLines={1}
        />
        {sideNote ? (
          <Text style={styles.sideNote} numberOfLines={1}>
            {sideNote}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );

  if (!hasSwipeActions) {
    return itemContent;
  }

  return (
    <View style={[styles.swipeWrapper, ...shape]}>
      <ReanimatedSwipeable
        ref={swipeableRef}
        friction={2}
        leftThreshold={40}
        rightThreshold={40}
        overshootLeft={false}
        overshootRight={false}
        renderLeftActions={onDuplicateToday ? renderLeftActions : undefined}
        renderRightActions={onEdit || onDelete ? renderRightActions : undefined}
        // Fundo opaco atrás da linha: as ações coloridas não vazam pelos cantos arredondados
        childrenContainerStyle={styles.swipeRowBase}
      >
        {itemContent}
      </ReanimatedSwipeable>
    </View>
  );
};

const styles = StyleSheet.create({
  swipeWrapper: {
    marginBottom: spacing[4],
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  swipeRowBase: {
    backgroundColor: colors.background,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    minHeight: layout.rowMinHeight,
    paddingVertical: spacing[5],
    paddingHorizontal: layout.cardPadding,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderGlass,
  },
  joinAbove: {
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderTopWidth: 0,
  },
  joinBelow: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    marginBottom: 0,
  },
  iconContainer: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailsContainer: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  details: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  sharedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
  },
  sharedBadgeText: {
    ...typography.text.caption,
    fontWeight: typography.weight.bold,
    color: colors.coupleLight,
    fontVariant: ['tabular-nums'],
  },
  amountContainer: {
    alignItems: 'flex-end',
    maxWidth: '42%',
  },
  amount: {
    ...typography.monetary.body,
  },
  sideNote: {
    ...typography.text.caption,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  leftActionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
  },
  duplicateActionBtn: {
    backgroundColor: colors.income,
    width: 86,
    height: '100%',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  rightActionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
    gap: 6,
  },
  editActionBtn: {
    backgroundColor: colors.accentBlue,
    width: 68,
    height: '100%',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  deleteActionBtn: {
    backgroundColor: colors.expense,
    width: 68,
    height: '100%',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.onAccent,
  },
});
