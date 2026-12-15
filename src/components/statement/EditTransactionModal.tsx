import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useFinancial } from '../../context/FinancialContext';
import { colors, withAlpha } from '../../theme/colors';
import {
  Category,
  Transaction,
  TransactionClassification,
} from '../../types';
import {
  formatCentsToBRL,
  formatDateTimeBR,
  maskValue,
} from '../../utils/formatters';
import { isCreditMethodName } from '../../utils/billing';
import { DateTimePickerModal } from '../DateTimePickerModal';
import { OptionPickerModal, PickerOption } from '../OptionPickerModal';
import { ReceiptAttachmentBox } from '../ReceiptAttachmentBox';
import { TagSelector } from '../TagSelector';
import { LockedFields, TransactionLockBanner } from './TransactionLock';
import { describeTransactionLock } from '../../domain/closures';
import { runWithPressLock } from '../../utils/pressLock';
import { fromCents } from '../../utils/currencyMath';

interface EditTransactionModalProps {
  visible: boolean;
  transaction: Transaction | null;
  onClose: () => void;
  /** A exclusão (com confirmação) fica com quem abriu o modal */
  onRequestDelete?: (transaction: Transaction) => void;
}

export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  visible,
  transaction,
  onClose,
  onRequestDelete,
}) => {
  // O Modal fica sempre montado e só `visible` muda: desmontá-lo ainda visível (ao
  // limpar o lançamento) deixava o diálogo nativo do Android num estado sujo, e o
  // próximo toque numa linha só abria a edição depois de trocar de aba.
  const [shown, setShown] = useState<Transaction | null>(transaction);
  // Ajuste de estado na renderização (padrão do React para "acompanhar a prop")
  if (transaction && transaction !== shown) setShown(transaction);
  const isOpen = visible && Boolean(transaction);

  // Voltar/ESC com o teclado aberto só fecha o teclado (mesma regra do ModalSheet)
  const handleRequestClose = () => {
    if (Keyboard.isVisible()) {
      Keyboard.dismiss();
      return;
    }
    onClose();
  };

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="slide"
      onRequestClose={handleRequestClose}
      statusBarTranslucent
    >
      {/* Dentro do Modal o Android não redimensiona a janela (edge-to-edge): a folha
          sobe com padding, deixando "Excluir / Salvar Alterações" e os seletores à vista */}
      <KeyboardAvoidingView behavior="padding" style={styles.keyboardContainer}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          {shown && (
            <EditTransactionForm
              key={shown.id}
              transaction={shown}
              onClose={onClose}
              onRequestDelete={onRequestDelete}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const EditTransactionForm: React.FC<{
  transaction: Transaction;
  onClose: () => void;
  onRequestDelete?: (transaction: Transaction) => void;
}> = ({ transaction, onClose, onRequestDelete }) => {
  const {
    categories,
    allCategories,
    accounts,
    activeAccounts,
    creditCards,
    paymentMethods,
    updateTransaction,
    tags,
    addTag,
    getTransactionTags,
    closures,
    isPrivacyMode,
  } = useFinancial();
  // Acerto do casal trava valor, data, conta e divisão; mês fechado só avisa
  const lock = describeTransactionLock(transaction, closures);
  const isLocked = lock?.kind === 'settled';

  const hiddenInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [classification, setClassification] =
    useState<TransactionClassification>(transaction.classification);
  // Transferência e ajuste só deixam editar valor, data, descrição e contas
  const isTransfer = transaction.classification === 'transferencia_interna';
  const isAdjustment = transaction.classification === 'ajuste_saldo';
  const isMovement = isTransfer || isAdjustment;
  // Ajuste guarda o valor com sinal: edita-se o módulo e o sinal é mantido
  const adjustmentSign = transaction.amount < 0 ? -1 : 1;
  const [cents, setCents] = useState<number>(
    Math.round(Math.abs(transaction.amount) * 100)
  );
  const [title, setTitle] = useState(transaction.title);
  const [dateTime, setDateTime] = useState(transaction.date);
  const [isDatePickerVisible, setIsDatePickerVisible] = useState(false);
  const [activePicker, setActivePicker] = useState<
    'category' | 'subcategory' | 'payment' | 'account' | 'destination' | 'card' | null
  >(null);
  const [saving, setSaving] = useState(false);
  // Trava síncrona: o estado `saving` sozinho deixa passar dois toques no mesmo frame
  const saveLock = useRef(false);
  const [receiptUri, setReceiptUri] = useState<string | undefined>(
    transaction.receiptUri
  );
  const [selectedTags, setSelectedTags] = useState<string[]>(
    transaction.tags || []
  );

  useEffect(() => {
    let mounted = true;
    getTransactionTags(transaction.id)
      .then((loadedTags) => {
        if (mounted && loadedTags.length > 0) {
          setSelectedTags(loadedTags);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [transaction.id, getTransactionTags]);

  const [isInputFocused, setIsInputFocused] = useState(false);
  const [cursorVisible, setCursorVisible] = useState(true);

  useEffect(() => {
    if (!isInputFocused) return;
    const interval = setInterval(() => {
      setCursorVisible((prev) => !prev);
    }, 530);
    return () => clearInterval(interval);
  }, [isInputFocused]);

  const filteredCategories = useMemo(
    () =>
      categories
        .filter((c) => c.classification === classification)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [categories, classification]
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    transaction.categoryId
  );
  const [selectedSubcategory, setSelectedSubcategory] = useState<
    string | undefined
  >(transaction.subcategory);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState<
    string | undefined
  >(transaction.paymentMethodId);
  const [isShared, setIsShared] = useState<boolean>(!!transaction.isShared);

  const selectedCategory =
    filteredCategories.find((c) => c.id === selectedCategoryId) ||
    // Categoria inativa continua aparecendo no lançamento antigo que a usa
    allCategories.find((c) => c.id === selectedCategoryId) ||
    (filteredCategories.length > 0 ? filteredCategories[0] : null);

  const activePaymentMethod = useMemo(() => {
    if (selectedPaymentMethodId) {
      const found = paymentMethods.find((p) => p.id === selectedPaymentMethodId);
      if (found) return found;
    }
    return paymentMethods[0] || null;
  }, [paymentMethods, selectedPaymentMethodId]);

  // Conta e cartão: compra no crédito vai para a fatura; o resto mexe no saldo da conta
  const isCredit =
    !isMovement &&
    classification !== 'receita' &&
    isCreditMethodName(activePaymentMethod?.name) &&
    creditCards.some((c) => c.isActive);
  const [selectedAccountId, setSelectedAccountId] = useState<string | undefined>(
    transaction.accountId
  );
  const [selectedDestinationId, setSelectedDestinationId] = useState<string | undefined>(
    transaction.destinationAccountId
  );
  const [selectedCardId, setSelectedCardId] = useState<string | undefined>(() => {
    if (transaction.creditCardId) return transaction.creditCardId;
    return creditCards.find((c) => c.isActive)?.id;
  });
  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);
  const selectedDestination = accounts.find((a) => a.id === selectedDestinationId);
  const selectedCard = creditCards.find((c) => c.id === selectedCardId);

  const handleSelectPaymentMethod = (id: string) => {
    setSelectedPaymentMethodId(id);
    const method = paymentMethods.find((p) => p.id === id);
    // Saindo do crédito (ou já com conta), a conta passa a ser a da forma de pagamento.
    // Lançamento antigo sem conta continua sem conta: não mexe em saldo sem o usuário escolher.
    if (method?.accountId && (selectedAccountId || transaction.creditCardId)) {
      setSelectedAccountId(method.accountId);
    }
  };

  const accountOptions: PickerOption[] = useMemo(
    () => [
      ...(isMovement
        ? []
        : [
            {
              value: '',
              label: 'Sem conta',
              subtitle: 'Não mexe no saldo de nenhuma conta',
              icon: 'remove-circle-outline',
              iconFamily: 'ionicons' as const,
              color: colors.textMuted,
            },
          ]),
      ...activeAccounts.map((a) => ({
        value: a.id,
        label: a.name,
        icon: 'wallet-outline',
        iconFamily: 'ionicons' as const,
        color: a.color,
      })),
    ],
    [activeAccounts, isMovement]
  );

  const cardOptions: PickerOption[] = useMemo(
    () =>
      creditCards
        .filter((c) => c.isActive)
        .map((c) => ({
          value: c.id,
          label: c.name,
          subtitle: c.lastDigits ? `•••• ${c.lastDigits}` : undefined,
          icon: 'card-outline',
          iconFamily: 'ionicons' as const,
          color: c.color,
        })),
    [creditCards]
  );

  const categoryOptions: PickerOption[] = useMemo(
    () =>
      filteredCategories.map((cat) => ({
        value: cat.id,
        label: cat.name,
        subtitle:
          cat.subcategories.length > 0
            ? `${cat.subcategories.length} ${
                cat.subcategories.length === 1 ? 'subcategoria' : 'subcategorias'
              }`
            : undefined,
        icon: cat.icon,
        iconFamily: 'material',
        color: cat.color,
      })),
    [filteredCategories]
  );

  const subcategoryOptions: PickerOption[] = useMemo(
    () =>
      (selectedCategory?.subcategories || []).map((sub, idx) => ({
        value: sub,
        label: sub,
        icon: selectedCategory?.icon || 'label',
        iconFamily: 'material',
        color: selectedCategory?.color || colors.primaryLight,
        badgeText: idx === 0 ? 'Padrão' : undefined,
      })),
    [selectedCategory]
  );

  const paymentOptions: PickerOption[] = useMemo(
    () =>
      paymentMethods.map((pm) => ({
        value: pm.id,
        label: pm.name,
        icon: pm.icon,
        iconFamily: 'ionicons',
        color: pm.color,
        badgeText: pm.isFavorite ? 'Preferida' : undefined,
      })),
    [paymentMethods]
  );

  const handleAmountChange = (text: string) => {
    const cleanDigits = text.replace(/\D/g, '');
    if (!cleanDigits) {
      setCents(0);
      return;
    }
    const newCents = parseInt(cleanDigits, 10);
    if (newCents > 99999999999) return;
    setCents(newCents);
  };

  const handleSelectCategory = (cat: Category) => {
    setSelectedCategoryId(cat.id);
    setSelectedSubcategory(cat.subcategories[0]);
  };

  const saveChanges = async () => {
    const numericAmount = fromCents(cents);
    if (numericAmount <= 0) {
      Alert.alert('Valor Obrigatório', 'Informe um valor válido maior que zero.');
      hiddenInputRef.current?.focus();
      return;
    }

    if (!isMovement && !selectedCategory) {
      Alert.alert('Categoria Obrigatória', 'Selecione uma categoria.');
      return;
    }
    if (isCredit && !selectedCard) {
      Alert.alert('Cartão Obrigatório', 'Selecione o cartão da compra.');
      return;
    }

    const updated: Transaction = isMovement
      ? {
          ...transaction,
          title: title.trim() || transaction.title,
          amount: isAdjustment ? adjustmentSign * numericAmount : numericAmount,
          date: dateTime,
          accountId: selectedAccountId,
          destinationAccountId: isTransfer ? selectedDestinationId : transaction.destinationAccountId,
          tags: selectedTags,
          receiptUri,
        }
      : {
          ...transaction,
          title: title.trim() || (selectedCategory as Category).name,
          amount: numericAmount,
          date: dateTime,
          classification,
          categoryId: (selectedCategory as Category).id,
          categoryName: (selectedCategory as Category).name,
          categoryIcon: (selectedCategory as Category).icon,
          categoryColor: (selectedCategory as Category).color,
          subcategory: selectedSubcategory,
          paymentMethodId: activePaymentMethod?.id,
          paymentMethodName: activePaymentMethod?.name,
          creditCardId: isCredit ? selectedCard?.id : undefined,
          accountId: isCredit ? undefined : selectedAccountId || undefined,
          isShared: classification === 'receita' ? false : isShared,
          paidBy: isShared ? (transaction.paidBy || 'me') : undefined,
          tags: selectedTags,
          receiptUri,
        };

    setSaving(true);
    try {
      await updateTransaction(updated);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível salvar', err instanceof Error ? err.message : 'Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = () => runWithPressLock(saveLock, saveChanges);

  const handleDelete = () => {
    onRequestDelete?.(transaction);
  };

  /** Linha clicável que abre um seletor (conta, destino, cartão). */
  const renderPickerRow = (
    label: string,
    text: string,
    color: string,
    icon: keyof typeof Ionicons.glyphMap,
    picker: 'account' | 'destination' | 'card'
  ) => (
    <View style={styles.fieldBlock}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TouchableOpacity
        style={styles.pickerTrigger}
        onPress={() => setActivePicker(picker)}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${text}`}
      >
        <View style={styles.pickerLeft}>
          <View style={[styles.pickerIconBox, { backgroundColor: `${color}22` }]}>
            <Ionicons name={icon} size={16} color={color} />
          </View>
          <Text style={styles.pickerMainText} numberOfLines={1}>
            {text}
          </Text>
        </View>
        <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
      </TouchableOpacity>
    </View>
  );

  // Modo Privacidade: o valor só aparece enquanto está sendo digitado
  const formattedAmount = maskValue(formatCentsToBRL(cents), isPrivacyMode && !isInputFocused);

  return (
    <View style={styles.sheet}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.titleText}>Editar Lançamento</Text>
          <Text style={styles.subtitleText}>Altere os detalhes do registro</Text>
        </View>
        <TouchableOpacity
          style={styles.closeBtn}
          onPress={onClose}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Fechar edição"
        >
          <Ionicons name="close" size={20} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {lock ? <TransactionLockBanner lock={lock} /> : null}
        <LockedFields locked={isLocked}>
        {/* Seletor de Tipo (não vale para transferência e ajuste) */}
        {!isMovement && (
        <View style={styles.typeSelectorRow}>
          {(
            [
              {
                type: 'despesa_variavel' as const,
                label: 'Variável',
                color: colors.accentYellow,
              },
              {
                type: 'despesa_fixa' as const,
                label: 'Fixa',
                color: colors.primaryLight,
              },
              {
                type: 'receita' as const,
                label: 'Receita',
                color: colors.income,
              },
            ] as const
          ).map((item) => {
            const isSelected = classification === item.type;
            return (
              <TouchableOpacity
                key={item.type}
                style={[
                  styles.typeButton,
                  isSelected && {
                    backgroundColor: `${item.color}25`,
                    borderColor: item.color,
                  },
                ]}
                onPress={() => {
                  setClassification(item.type);
                  const firstOfNewType = categories
                    .filter((c) => c.classification === item.type)
                    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0];
                  if (firstOfNewType) {
                    setSelectedCategoryId(firstOfNewType.id);
                    setSelectedSubcategory(firstOfNewType.subcategories[0]);
                  } else {
                    setSelectedCategoryId('');
                    setSelectedSubcategory(undefined);
                  }
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
              >
                <Text
                  style={[
                    styles.typeButtonText,
                    isSelected && {
                      color: item.color,
                      fontWeight: '700',
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        )}

        {/* Input de Valor Estilo Bancário Fluido */}
        <Pressable
          style={styles.amountBox}
          onPress={() => hiddenInputRef.current?.focus()}
          accessibilityRole="button"
          accessibilityLabel={`Valor, ${formattedAmount}`}
          accessibilityHint="Toque para editar o valor"
        >
          <Text style={styles.inputLabel}>Valor</Text>
          <View style={styles.amountDisplayRow}>
            <Text
              style={[
                styles.amountDisplayText,
                {
                  color:
                    classification === 'receita'
                      ? colors.income
                      : colors.textPrimary,
                },
              ]}
            >
              {formattedAmount}
            </Text>
            {isInputFocused && (
              <View
                style={[
                  styles.cursor,
                  {
                    backgroundColor:
                      classification === 'receita'
                        ? colors.income
                        : colors.primaryLight,
                    opacity: cursorVisible ? 1 : 0,
                  },
                ]}
              />
            )}
          </View>
          <TextInput
            ref={hiddenInputRef}
            style={styles.hiddenInput}
            // Campo técnico (só recebe os dígitos): não vaza o valor ao leitor de tela
            importantForAccessibility="no"
            accessibilityElementsHidden
            value={cents > 0 ? cents.toString() : ''}
            onChangeText={handleAmountChange}
            keyboardType="number-pad"
            onFocus={() => setIsInputFocused(true)}
            onBlur={() => setIsInputFocused(false)}
            caretHidden={true}
          />
        </Pressable>
        </LockedFields>

        {/* Descrição */}
        <View style={styles.fieldBlock}>
          <Text style={styles.inputLabel}>Descrição</Text>
          <TextInput
            style={styles.textInput}
            value={title}
            onChangeText={setTitle}
            placeholder="Ex: Almoço, Mercado..."
            placeholderTextColor={colors.textMuted}
          />
        </View>

        {!isMovement && (
        <>
        {/* Categoria (Modal Vertical) */}
        <View style={styles.fieldBlock}>
          <Text style={styles.inputLabel}>Categoria</Text>
          <TouchableOpacity
            style={styles.pickerTrigger}
            onPress={() => setActivePicker('category')}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`Categoria: ${selectedCategory?.name || 'não escolhida'}`}
          >
            <View style={styles.pickerLeft}>
              <View
                style={[
                  styles.pickerIconBox,
                  {
                    backgroundColor: `${
                      selectedCategory?.color || colors.primaryLight
                    }22`,
                  },
                ]}
              >
                <MaterialIcons
                  name={
                    (selectedCategory?.icon as keyof typeof MaterialIcons.glyphMap) ||
                    'folder'
                  }
                  size={18}
                  color={selectedCategory?.color || colors.primaryLight}
                />
              </View>
              <Text style={styles.pickerMainText} numberOfLines={1}>
                {selectedCategory?.name || 'Selecione uma categoria'}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Subcategoria (Modal Vertical) */}
        {selectedCategory && selectedCategory.subcategories.length > 0 && (
          <View style={styles.fieldBlock}>
            <Text style={styles.inputLabel}>Subcategoria</Text>
            <TouchableOpacity
              style={styles.pickerTrigger}
              onPress={() => setActivePicker('subcategory')}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={`Subcategoria: ${selectedSubcategory || selectedCategory.subcategories[0]}`}
            >
              <View style={styles.pickerLeft}>
                <View
                  style={[
                    styles.pickerIconBox,
                    { backgroundColor: `${selectedCategory.color}18` },
                  ]}
                >
                  <Ionicons
                    name="pricetag-outline"
                    size={16}
                    color={selectedCategory.color}
                  />
                </View>
                <Text style={styles.pickerMainText} numberOfLines={1}>
                  {selectedSubcategory || selectedCategory.subcategories[0]}
                </Text>
              </View>
              <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        )}

        <LockedFields locked={isLocked}>
        {/* Forma de Pagamento (Modal Vertical) */}
        <View style={styles.fieldBlock}>
          <Text style={styles.inputLabel}>Forma de Pagamento</Text>
          <TouchableOpacity
            style={styles.pickerTrigger}
            onPress={() => setActivePicker('payment')}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`Forma de pagamento: ${activePaymentMethod?.name || 'não escolhida'}`}
          >
            <View style={styles.pickerLeft}>
              <View
                style={[
                  styles.pickerIconBox,
                  {
                    backgroundColor: `${
                      activePaymentMethod?.color || colors.primaryLight
                    }22`,
                  },
                ]}
              >
                <Ionicons
                  name={
                    (activePaymentMethod?.icon as keyof typeof Ionicons.glyphMap) ||
                    'wallet-outline'
                  }
                  size={16}
                  color={activePaymentMethod?.color || colors.primaryLight}
                />
              </View>
              <Text style={styles.pickerMainText} numberOfLines={1}>
                {activePaymentMethod?.name || 'Selecione a forma de pagamento'}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Divisão com o casal: mesmo controle do Lançar */}
        {classification !== 'receita' && (
            <View style={styles.fieldBlock}>
              <View style={[styles.sharedToggleBox, isShared && styles.sharedToggleBoxActive]}>
                <View style={styles.sharedToggleLeft}>
                  <Ionicons
                    name="people"
                    size={18}
                    color={isShared ? colors.coupleLight : colors.textMuted}
                    accessibilityElementsHidden
                    importantForAccessibility="no"
                  />
                  <View style={styles.sharedTexts}>
                    <Text style={styles.sharedToggleText}>Dividir esta despesa</Text>
                    <Text style={styles.sharedToggleHint}>
                      {isShared ? 'Entra no acerto do casal' : 'Só sua: não entra no acerto do casal'}
                    </Text>
                  </View>
                </View>
                <Switch
                  value={isShared}
                  onValueChange={setIsShared}
                  disabled={isLocked}
                  trackColor={{ false: colors.border, true: colors.coupleDark }}
                  thumbColor={isShared ? colors.coupleLight : colors.textMuted}
                  accessibilityLabel="Dividir esta despesa com a outra pessoa"
                />
              </View>
            </View>
          )}
        </LockedFields>

        </>
        )}

        <LockedFields locked={isLocked}>
        {/* Conta, destino ou cartão: onde o dinheiro entra/sai */}
        {isCredit
          ? renderPickerRow(
              'Cartão (vai para a fatura)',
              selectedCard?.name ?? 'Selecione o cartão',
              selectedCard?.color ?? colors.primaryLight,
              'card-outline',
              'card'
            )
          : renderPickerRow(
              isTransfer
                ? transaction.transferType === 'vault_to_bank'
                  ? 'Conta que recebe o resgate'
                  : 'Conta de origem'
                : 'Conta',
              selectedAccount?.name ?? 'Sem conta (não mexe em saldo)',
              selectedAccount?.color ?? colors.textMuted,
              'wallet-outline',
              'account'
            )}
        {isTransfer && transaction.transferType === 'bank_to_bank'
          ? renderPickerRow(
              'Conta de destino',
              selectedDestination?.name ?? 'Selecione a conta',
              selectedDestination?.color ?? colors.textMuted,
              'arrow-forward-circle-outline',
              'destination'
            )
          : null}

        {/* Data & Horário */}
        <View style={styles.fieldBlock}>
          <Text style={styles.inputLabel}>Data & Horário</Text>
          <TouchableOpacity
            style={styles.dateTimeSelector}
            onPress={() => setIsDatePickerVisible(true)}
            accessibilityRole="button"
            accessibilityLabel={`Data e hora: ${formatDateTimeBR(dateTime)}`}
          >
            <View style={styles.dateTimeLeft}>
              <Ionicons
                name="calendar"
                size={18}
                color={colors.primaryLight}
              />
              <Text style={styles.dateTimeText}>
                {formatDateTimeBR(dateTime)}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        </View>

        </LockedFields>

        {/* Tags */}
        <View style={styles.fieldBlock}>
          <TagSelector
            availableTags={tags}
            selectedTags={selectedTags}
            onToggleTag={(tagName) =>
              setSelectedTags((prev) =>
                prev.includes(tagName)
                  ? prev.filter((t) => t !== tagName)
                  : [...prev, tagName]
              )
            }
            onCreateTag={addTag}
          />
        </View>

        {/* Anexo / Foto do Comprovante (sem nested Modal para funcionar no iOS) */}
        <View style={styles.fieldBlock}>
          <ReceiptAttachmentBox
            receiptUri={receiptUri}
            onChangeReceipt={setReceiptUri}
            inlinePreview
          />
        </View>

        {/* Botões de Ação */}
        <View style={styles.actionButtonsRow}>
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={handleDelete}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Excluir lançamento"
          >
            <Ionicons name="trash-outline" size={18} color={colors.expense} />
            <Text style={styles.deleteBtnText}>Excluir</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.saveBtn, (saving || cents <= 0) && { opacity: 0.6 }]}
            onPress={() => void handleSave()}
            disabled={saving || cents <= 0}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={saving ? 'Salvando' : 'Salvar alterações'}
          >
            <Ionicons name="checkmark" size={18} color={colors.onAccent} />
            <Text style={styles.saveBtnText}>{saving ? 'Salvando…' : 'Salvar Alterações'}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Modal Seletor de Data e Horário */}
      <DateTimePickerModal
        visible={isDatePickerVisible}
        initialDateTime={dateTime}
        onClose={() => setIsDatePickerVisible(false)}
        onConfirm={(val) => setDateTime(val)}
      />

      {/* Overlays Verticais Internos (inlineOverlay evita nested Modal) */}
      <OptionPickerModal
        inlineOverlay
        visible={activePicker === 'category'}
        onClose={() => setActivePicker(null)}
        title="Selecionar Categoria"
        options={categoryOptions}
        selectedValue={selectedCategory?.id}
        searchable={categoryOptions.length > 6}
        searchPlaceholder="Buscar categoria..."
        onSelect={(opt) => {
          const found = filteredCategories.find((c) => c.id === opt.value);
          if (found) handleSelectCategory(found);
        }}
      />

      <OptionPickerModal
        inlineOverlay
        visible={activePicker === 'subcategory'}
        onClose={() => setActivePicker(null)}
        title="Selecionar Subcategoria"
        subtitle={selectedCategory?.name}
        options={subcategoryOptions}
        selectedValue={selectedSubcategory}
        searchable={subcategoryOptions.length > 6}
        searchPlaceholder="Buscar subcategoria..."
        onSelect={(opt) => setSelectedSubcategory(opt.value)}
      />

      <OptionPickerModal
        inlineOverlay
        visible={activePicker === 'payment'}
        onClose={() => setActivePicker(null)}
        title="Forma de Pagamento"
        options={paymentOptions}
        selectedValue={activePaymentMethod?.id}
        searchable={paymentOptions.length > 6}
        searchPlaceholder="Buscar forma de pagamento..."
        onSelect={(opt) => handleSelectPaymentMethod(opt.value)}
      />

      <OptionPickerModal
        inlineOverlay
        visible={activePicker === 'account'}
        onClose={() => setActivePicker(null)}
        title={isTransfer ? 'Conta de origem' : 'Conta'}
        options={accountOptions}
        selectedValue={selectedAccountId ?? ''}
        onSelect={(opt) => setSelectedAccountId(opt.value || undefined)}
      />

      <OptionPickerModal
        inlineOverlay
        visible={activePicker === 'destination'}
        onClose={() => setActivePicker(null)}
        title="Conta de destino"
        options={accountOptions.filter((o) => o.value !== selectedAccountId)}
        selectedValue={selectedDestinationId}
        onSelect={(opt) => setSelectedDestinationId(opt.value)}
      />

      <OptionPickerModal
        inlineOverlay
        visible={activePicker === 'card'}
        onClose={() => setActivePicker(null)}
        title="Cartão de crédito"
        options={cardOptions}
        selectedValue={selectedCardId}
        onSelect={(opt) => setSelectedCardId(opt.value)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: '90%',
    paddingBottom: 24,
    position: 'relative',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  titleText: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitleText: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 20,
  },
  typeSelectorRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  typeButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  typeButtonText: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: '600',
  },
  amountBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    position: 'relative',
  },
  amountDisplayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  amountDisplayText: {
    fontSize: 32,
    fontWeight: '800',
    textAlign: 'center',
  },
  cursor: {
    width: 3,
    height: 32,
    borderRadius: 2,
    marginLeft: 4,
  },
  hiddenInput: {
    position: 'absolute',
    opacity: 0.01,
    width: 1,
    height: 1,
    bottom: 0,
  },
  fieldBlock: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  textInput: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.textPrimary,
  },
  pickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  pickerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  pickerIconBox: {
    width: 32,
    height: 32,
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
  dateTimeSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dateTimeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateTimeText: {
    fontSize: 13,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
    marginBottom: 20,
  },
  deleteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(colors.danger, 0.15),
    borderWidth: 1,
    borderColor: withAlpha(colors.danger, 0.3),
    borderRadius: 14,
    paddingVertical: 14,
    gap: 6,
  },
  deleteBtnText: {
    color: colors.expense,
    fontSize: 14,
    fontWeight: '700',
  },
  saveBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    gap: 6,
  },
  saveBtnText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
  sharedToggleBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sharedToggleBoxActive: {
    borderColor: colors.coupleDark,
    backgroundColor: withAlpha(colors.coupleDark, 0.12),
  },
  sharedToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 12,
  },
  sharedTexts: {
    flex: 1,
  },
  sharedToggleText: {
    fontSize: 14,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  sharedToggleHint: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
});
