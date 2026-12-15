import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ImportBatchSection } from '../components/import/ImportBatchSection';
import { ReconcileCard } from '../components/import/ReconcileCard';
import { OptionPickerModal } from '../components/OptionPickerModal';
import { ScreenContainer } from '../components/ScreenContainer';
import { useStatementImport } from '../hooks/useStatementImport';
import { colors, withAlpha } from '../theme/colors';

export default function ImportStatementScreen() {
  const {
    router,
    isLoadingFile,
    isImporting,
    fileName,
    parsedItems,
    itemsToImport,
    totalAmount,
    reconcileAccount,
    reconciliation,
    onlyInAppTransactions,
    statementBalanceCents,
    handleAdjustBalance,
    selectedCategory,
    selectedPaymentMethod,
    selectedCard,
    categoryOptions,
    paymentOptions,
    cardOptions,
    hasCards,
    activePicker,
    setActivePicker,
    setSelectedCategoryId,
    setSelectedPaymentMethodId,
    setSelectedCardId,
    handlePickDocument,
    handleConfirmImport,
  } = useStatementImport();

  return (
    <ScreenContainer>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Importar Extrato Bancário</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Card Explicativo e Botão de Escolha de Arquivo */}
      <View style={styles.uploadCard}>
        <View style={styles.uploadIconCircle}>
          <Ionicons
            name="cloud-upload-outline"
            size={36}
            color={colors.primaryLight}
          />
        </View>
        <Text style={styles.uploadTitle}>Selecione seu Extrato</Text>
        <Text style={styles.uploadSubtitle}>
          Suporta arquivos .OFX e .CSV exportados do seu banco (Nubank, Itaú,
          Bradesco, Inter, C6, etc.). 100% processado no seu celular.
        </Text>

        <TouchableOpacity
          style={styles.pickButton}
          onPress={handlePickDocument}
          disabled={isLoadingFile}
          activeOpacity={0.8}
        >
          {isLoadingFile ? (
            <ActivityIndicator size="small" color={colors.onAccent} />
          ) : (
            <>
              <Ionicons name="document-text-outline" size={18} color={colors.onAccent} />
              <Text style={styles.pickButtonText}>
                {fileName ? 'Trocar Arquivo' : 'Escolher Arquivo do Celular'}
              </Text>
            </>
          )}
        </TouchableOpacity>

        {fileName && (
          <View style={styles.fileBadge}>
            <Ionicons name="checkmark-circle" size={14} color={colors.income} />
            <Text style={styles.fileBadgeText} numberOfLines={1}>
              {fileName} ({parsedItems.length} transações)
            </Text>
          </View>
        )}
      </View>

      {/* Configurações padrão para o lote */}
      {parsedItems.length > 0 && (
        <ReconcileCard
          account={reconcileAccount}
          result={reconciliation}
          onlyInApp={onlyInAppTransactions}
          statementBalanceCents={statementBalanceCents}
          onAdjustBalance={handleAdjustBalance}
        />
      )}

      {parsedItems.length > 0 && (
        <ImportBatchSection
          parsedItems={itemsToImport}
          totalAmount={totalAmount}
          category={selectedCategory}
          paymentMethod={selectedPaymentMethod}
          card={selectedCard}
          showCardPicker={hasCards}
          isImporting={isImporting}
          onOpenCategory={() => setActivePicker('category')}
          onOpenPayment={() => setActivePicker('payment')}
          onOpenCard={() => setActivePicker('card')}
          onConfirm={handleConfirmImport}
        />
      )}

      {/* Modais Verticais para Categoria e Forma de Pagamento */}
      <OptionPickerModal
        visible={activePicker === 'category'}
        onClose={() => setActivePicker(null)}
        title="Categoria Padrão"
        subtitle="Aplicada às transações não reconhecidas"
        options={categoryOptions}
        selectedValue={selectedCategory?.id}
        searchable={categoryOptions.length > 6}
        searchPlaceholder="Buscar categoria..."
        onSelect={(opt) => setSelectedCategoryId(opt.value)}
      />

      <OptionPickerModal
        visible={activePicker === 'payment'}
        onClose={() => setActivePicker(null)}
        title="Conta / Forma de Pagamento"
        options={paymentOptions}
        selectedValue={selectedPaymentMethod?.id}
        searchable={paymentOptions.length > 6}
        searchPlaceholder="Buscar forma de pagamento..."
        onSelect={(opt) => setSelectedPaymentMethodId(opt.value)}
      />

      <OptionPickerModal
        visible={activePicker === 'card'}
        onClose={() => setActivePicker(null)}
        title="Fatura de cartão"
        subtitle="Compras de cartão entram na fatura"
        options={cardOptions}
        selectedValue={selectedCard?.id ?? ''}
        onSelect={(opt) => setSelectedCardId(opt.value || null)}
      />
    </ScreenContainer>
  );
}
const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingTop: 8,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  uploadCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 20,
  },
  uploadIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: withAlpha(colors.primary, 0.15),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  uploadTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 6,
  },
  uploadSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  pickButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    width: '100%',
  },
  pickButtonText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
  fileBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    backgroundColor: withAlpha(colors.primary, 0.1),
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  fileBadgeText: {
    fontSize: 11,
    color: colors.income,
    fontWeight: '600',
  },
});
