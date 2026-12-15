import React, { useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import ReanimatedSwipeable, {
  SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useFinancial } from '../context/FinancialContext';
import { colors, withAlpha } from '../theme/colors';
import { Transaction } from '../types';
import { canRepeatToday } from '../utils/classification';
import {
  formatCurrency,
  formatDateBR,
  formatPercentage,
  maskValue,
} from '../utils/formatters';
import { MoneyText } from './ui';

export interface TransactionItemProps {
  transaction: Transaction;
  onPress?: (transaction: Transaction) => void;
  onEdit?: (transaction: Transaction) => void;
  onDelete?: (transaction: Transaction) => void;
  onDuplicateToday?: (transaction: Transaction) => void;
  /** Só a hora (HH:mm): para listas agrupadas por dia, onde a data já está no cabeçalho */
  timeOnly?: boolean;
}

export const TransactionItem: React.FC<TransactionItemProps> = ({
  transaction,
  onPress: onPressProp,
  onEdit: onEditProp,
  onDelete,
  onDuplicateToday: onDuplicateProp,
  timeOnly = false,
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

  const getBadgeText = () => {
    if (isIncome) return 'Receita';
    if (isFixed) return 'Fixa';
    if (isInternalTransfer) return 'Transferência';
    if (isAdjustment) return 'Ajuste';
    if (isInvoicePayment) return 'Fatura';
    return 'Variável';
  };

  const getBadgeColor = () => {
    if (isIncome) return colors.income;
    if (isFixed) return colors.primaryLight;
    if (isInternalTransfer) return colors.secondary;
    if (isAdjustment || isInvoicePayment) return colors.textMuted;
    return colors.accentYellow;
  };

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
          <Text style={styles.actionBtnText}>Repetir Hoje</Text>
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

  const walletName = transaction.paymentMethodName || '';

  const itemContent = (
    <TouchableOpacity
      style={styles.container}
      activeOpacity={0.7}
      onPress={() => onPress && onPress(transaction)}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${transaction.title}, ${transaction.categoryName}, ${formattedAmount}, em ${formatDateBR(transaction.date)}`}
    >
      {/* Ícone da Categoria */}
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

      {/* Detalhes: Título, Categoria, Subcategoria e Badges */}
      <View style={styles.detailsContainer}>
        <Text style={styles.title} numberOfLines={1}>
          {transaction.title}
        </Text>

        <View style={styles.subRow}>
          <Text style={styles.categoryName} numberOfLines={1}>
            {transaction.categoryName}
            {transaction.subcategory ? ` • ${transaction.subcategory}` : ''}
          </Text>
        </View>

        {/* Linha de Badges Visuais (Tipo, Casal, Carteira/Conta, Anexo) */}
        <View style={styles.badgesRow}>
          <View
            style={[
              styles.classificationBadge,
              { backgroundColor: `${getBadgeColor()}18` },
            ]}
          >
            <Text
              style={[
                styles.classificationBadgeText,
                { color: getBadgeColor() },
              ]}
            >
              {getBadgeText()}
            </Text>
          </View>

          {/* Badge Violeta do Gasto Compartilhado 👥 X% */}
          {isShared && (
            <View style={styles.sharedBadge}>
              <Ionicons name="people" size={10} color={colors.coupleLight} />
              <Text style={styles.sharedBadgeText}>
                {formatPercentage(myWeight, 0)}
              </Text>
            </View>
          )}

          {/* Badge da Carteira / Conta Utilizada */}
          {walletName ? (
            <View style={styles.walletBadge}>
              <Ionicons
                name={
                  transaction.creditCardId
                    ? 'card-outline'
                    : 'business-outline'
                }
                size={12}
                color={colors.textSecondary}
              />
              <Text style={styles.walletBadgeText} numberOfLines={1}>
                {walletName}
              </Text>
            </View>
          ) : null}

          {/* Badge de Anexo de Comprovante */}
          {transaction.receiptUri ? (
            <View style={styles.receiptBadge}>
              <Ionicons
                name="attach-outline"
                size={11}
                color={colors.secondary}
              />
            </View>
          ) : null}
        </View>
      </View>

      {/* Valor e Data Formatada com Hora */}
      <View style={styles.amountContainer}>
        <MoneyText
          value={Math.abs(transaction.amount)}
          prefix={`${amountPrefix} `}
          privacy={isPrivacyMode}
          style={[styles.amount, { color: amountColor }]}
          numberOfLines={1}
        />
        <Text style={styles.date}>
          {timeOnly ? transaction.date.slice(11, 16) || formatDateBR(transaction.date) : formatDateBR(transaction.date)}
        </Text>
      </View>
    </TouchableOpacity>
  );

  if (!hasSwipeActions) {
    return itemContent;
  }

  return (
    <View style={styles.swipeWrapper}>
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
    marginBottom: 8,
    borderRadius: 16,
    overflow: 'hidden',
  },
  swipeRowBase: {
    backgroundColor: colors.background,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderGlass,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  detailsContainer: {
    flex: 1,
    marginRight: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  categoryName: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
    flexShrink: 1,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  classificationBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  classificationBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  sharedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.coupleSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: withAlpha(colors.couple, 0.35),
  },
  sharedBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.coupleLight,
    fontVariant: ['tabular-nums'],
  },
  walletBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.borderGlass,
    maxWidth: 150,
  },
  walletBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  receiptBadge: {
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.secondarySoft,
  },
  amountContainer: {
    alignItems: 'flex-end',
  },
  amount: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 2,
    fontVariant: ['tabular-nums'],
  },
  date: {
    fontSize: 11,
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
