import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { MoneyText } from '../ui';
import { colors, withAlpha } from '../../theme/colors';
import { ParsedBankTransaction } from '../../utils/bankStatementParser';

interface PickerTriggerProps {
  label: string;
  icon: string;
  iconFamily: 'material' | 'ionicons';
  color?: string;
  onPress: () => void;
  style?: object;
}

/** Botão que abre um OptionPickerModal mostrando o item escolhido. */
const PickerTrigger: React.FC<PickerTriggerProps> = ({
  label,
  icon,
  iconFamily,
  color,
  onPress,
  style,
}) => {
  const tint = color || colors.primaryLight;
  return (
    <TouchableOpacity
      style={[styles.pickerTrigger, style]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={styles.pickerLeft}>
        <View style={[styles.pickerIconBox, { backgroundColor: withAlpha(tint, 0.13) }]}>
          {iconFamily === 'material' ? (
            <MaterialIcons
              name={icon as keyof typeof MaterialIcons.glyphMap}
              size={18}
              color={tint}
            />
          ) : (
            <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={18} color={tint} />
          )}
        </View>
        <Text style={styles.pickerMainText} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
    </TouchableOpacity>
  );
};

interface ImportBatchSectionProps {
  parsedItems: ParsedBankTransaction[];
  totalAmount: number;
  category?: { name: string; icon: string; color: string };
  paymentMethod?: { name: string; icon: string; color: string };
  /** Cartão do extrato (null = extrato de conta). Só aparece se houver cartões. */
  card: { name: string; icon: string; color: string } | null;
  showCardPicker: boolean;
  isImporting: boolean;
  onOpenCategory: () => void;
  onOpenPayment: () => void;
  onOpenCard: () => void;
  onConfirm: () => void;
}

/** Padrões do lote (categoria e forma de pagamento), resumo, prévia e confirmação da importação. */
export const ImportBatchSection: React.FC<ImportBatchSectionProps> = ({
  parsedItems,
  totalAmount,
  category,
  paymentMethod,
  card,
  showCardPicker,
  isImporting,
  onOpenCategory,
  onOpenPayment,
  onOpenCard,
  onConfirm,
}) => (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>Categoria padrão</Text>
    <Text style={styles.sectionSubtitle}>
      Transações não reconhecidas pelo histórico receberão esta categoria:
    </Text>

    <PickerTrigger
      label={category?.name || 'Selecionar categoria padrão'}
      icon={category?.icon || 'folder'}
      iconFamily="material"
      color={category?.color}
      onPress={onOpenCategory}
    />

    {/* Forma de pagamento / Conta */}
    <Text style={[styles.sectionTitle, { marginTop: 14 }]}>Forma de pagamento</Text>
    <PickerTrigger
      label={paymentMethod?.name || 'Selecionar forma de pagamento'}
      icon={paymentMethod?.icon || 'wallet-outline'}
      iconFamily="ionicons"
      color={paymentMethod?.color}
      onPress={onOpenPayment}
      style={{ marginBottom: 14 }}
    />

    {showCardPicker && (
      <>
        <Text style={styles.sectionTitle}>É fatura de cartão?</Text>
        <Text style={styles.sectionSubtitle}>
          Compras de cartão entram na fatura e não mudam o saldo da conta.
        </Text>
        <PickerTrigger
          label={card?.name || 'Não, é extrato de conta'}
          icon={card?.icon || 'wallet-outline'}
          iconFamily="ionicons"
          color={card?.color}
          onPress={onOpenCard}
          style={{ marginBottom: 14 }}
        />
      </>
    )}

    {/* Resumo do Lote */}
    <View style={styles.summaryBox}>
      <View style={styles.summaryItem}>
        <Text style={styles.summaryLabel}>Lançamentos</Text>
        <Text style={styles.summaryValue}>{parsedItems.length}</Text>
      </View>
      <View style={styles.summaryDivider} />
      <View style={styles.summaryItem}>
        <Text style={styles.summaryLabel}>Valor total</Text>
        <MoneyText
          value={totalAmount}
          style={[styles.summaryValue, { color: colors.textPrimary }]}
        />
      </View>
    </View>

    {/* Lista de Pré-Visualização */}
    <Text style={[styles.sectionTitle, { marginTop: 16 }]}>Pré-Visualização das Transações</Text>

    <FlatList
      data={parsedItems}
      keyExtractor={(item) => item.id}
      scrollEnabled={false}
      renderItem={({ item }) => (
        <View style={styles.previewItem}>
          <View style={styles.previewLeft}>
            <Text style={styles.previewTitle} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={styles.previewDate}>{item.date}</Text>
          </View>

          <MoneyText
            value={item.amount}
            prefix={item.classification === 'receita' ? '+' : '-'}
            style={[
              styles.previewAmount,
              {
                color: item.classification === 'receita' ? colors.income : colors.expense,
              },
            ]}
          />
        </View>
      )}
    />

    {/* Botão de Confirmação */}
    <TouchableOpacity
      style={styles.confirmButton}
      onPress={onConfirm}
      disabled={isImporting || parsedItems.length === 0}
      activeOpacity={0.8}
    >
      {isImporting ? (
        <ActivityIndicator size="small" color={colors.onPrimary} />
      ) : (
        <>
          <Ionicons name="checkmark-done-outline" size={20} color={colors.onPrimary} />
          <Text style={styles.confirmButtonText}>
            Confirmar Importação ({parsedItems.length})
          </Text>
        </>
      )}
    </TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginBottom: 10,
  },
  pickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pickerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  pickerIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerMainText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    flex: 1,
  },
  summaryBox: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 11,
    color: colors.textMuted,
    marginBottom: 2,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  summaryDivider: {
    width: 1,
    height: '100%',
    backgroundColor: colors.border,
  },
  previewItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  previewLeft: {
    flex: 1,
    marginRight: 12,
  },
  previewTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  previewDate: {
    fontSize: 10,
    color: colors.textMuted,
  },
  previewAmount: {
    fontSize: 13,
    fontWeight: '700',
  },
  confirmButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.income,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 16,
  },
  confirmButtonText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
});
