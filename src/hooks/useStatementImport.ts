import { useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { PickerOption } from '../components/OptionPickerModal';
import { useFinancial } from '../context/FinancialContext';
import {
  appLinesForAccount,
  reconcileStatement,
  statementLinesFromParsed,
} from '../domain/reconciliation/reconcileStatement';
import {
  ParsedBankTransaction,
  parseCSV,
  parseOFX,
  parseOFXBalance,
} from '../utils/bankStatementParser';
import { fromCents } from '../utils/currencyMath';
import { runWithPressLock } from '../utils/pressLock';

/** Lê o conteúdo do arquivo como OFX ou CSV, pela extensão ou, sem ela, pelo conteúdo. */
const parseStatementContent = (
  fileName: string,
  content: string
): ParsedBankTransaction[] => {
  const lowerName = fileName.toLowerCase();
  if (lowerName.endsWith('.ofx')) return parseOFX(content);
  if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) return parseCSV(content);
  // Tenta detectar pelo conteúdo
  if (content.includes('<OFX>') || content.includes('<STMTTRN>')) return parseOFX(content);
  return parseCSV(content);
};

/** Estado e ações da tela Importar Extrato (escolha do arquivo, padrões do lote e confirmação). */
export function useStatementImport() {
  const router = useRouter();
  const { categories, paymentMethods, creditCards, accounts, transactions, importBankTransactions, adjustAccountBalance } =
    useFinancial();
  const adjustLock = useRef(false);
  const importLock = useRef(false);

  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedItems, setParsedItems] = useState<ParsedBankTransaction[]>([]);
  /** Saldo final do OFX (LEDGERBAL), em centavos. */
  const [statementBalanceCents, setStatementBalanceCents] = useState<number | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    categories[0]?.id || ''
  );
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState<
    string | undefined
  >(paymentMethods[0]?.id);
  /** Extrato de cartão: as compras entram na fatura (null = extrato de conta). */
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [activePicker, setActivePicker] = useState<'category' | 'payment' | 'card' | null>(
    null
  );

  const selectedCategory =
    categories.find((c) => c.id === selectedCategoryId) || categories[0];
  const selectedPaymentMethod =
    paymentMethods.find((pm) => pm.id === selectedPaymentMethodId) ||
    paymentMethods[0];

  const activeCards = useMemo(() => creditCards.filter((c) => c.isActive), [creditCards]);
  const selectedCard = activeCards.find((c) => c.id === selectedCardId) ?? null;

  /** Conta conferida: a da forma de pagamento do lote. Extrato de cartão não concilia. */
  const reconcileAccount = selectedCard
    ? null
    : accounts.find((a) => a.id === selectedPaymentMethod?.accountId && a.isActive) ?? null;

  const reconciliation = useMemo(() => {
    if (!reconcileAccount || parsedItems.length === 0) return null;
    const lines = statementLinesFromParsed(parsedItems);
    return reconcileStatement(lines, appLinesForAccount(transactions, reconcileAccount.id, lines));
  }, [reconcileAccount, parsedItems, transactions]);

  /** Só o que falta no app é gravado; sem conta conferida, o lote todo (dedupe pelo hash). */
  const itemsToImport = useMemo(() => {
    if (!reconciliation) return parsedItems;
    const missing = new Set(reconciliation.missing.map((l) => l.id));
    return parsedItems.filter((it) => missing.has(it.id));
  }, [reconciliation, parsedItems]);

  const onlyInAppTransactions = useMemo(() => {
    if (!reconciliation) return [];
    const ids = new Set(reconciliation.onlyInApp.map((l) => l.id));
    return transactions.filter((t) => ids.has(t.id));
  }, [reconciliation, transactions]);

  const handleAdjustBalance = () => {
    if (!reconcileAccount || statementBalanceCents == null) return;
    void runWithPressLock(adjustLock, async () => {
      try {
        await adjustAccountBalance(reconcileAccount.id, fromCents(statementBalanceCents), 'Conciliação de extrato', true);
      } catch (err: unknown) {
        Alert.alert('Saldo não ajustado', err instanceof Error ? err.message : 'Tente de novo.');
      }
    });
  };

  const cardOptions: PickerOption[] = useMemo(
    () => [
      {
        value: '',
        label: 'Não, é extrato de conta',
        icon: 'wallet-outline',
        iconFamily: 'ionicons',
      },
      ...activeCards.map((card) => ({
        value: card.id,
        label: card.lastDigits ? `${card.name} •••• ${card.lastDigits}` : card.name,
        icon: card.icon || 'card-outline',
        iconFamily: 'ionicons' as const,
        color: card.color,
      })),
    ],
    [activeCards]
  );

  const categoryOptions: PickerOption[] = useMemo(
    () =>
      categories.map((cat) => ({
        value: cat.id,
        label: cat.name,
        icon: cat.icon,
        iconFamily: 'material',
        color: cat.color,
        badgeText:
          cat.classification === 'receita'
            ? 'Receita'
            : cat.classification === 'despesa_fixa'
            ? 'Fixa'
            : 'Variável',
      })),
    [categories]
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

  const handlePickDocument = async () => {
    try {
      setIsLoadingFile(true);
      const result = await DocumentPicker.getDocumentAsync({
        type: ['*/*'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        setIsLoadingFile(false);
        return;
      }

      const file = result.assets[0];
      setFileName(file.name);

      const content = await FileSystem.readAsStringAsync(file.uri);
      const items = parseStatementContent(file.name, content);
      setStatementBalanceCents(parseOFXBalance(content));

      if (items.length === 0) {
        Alert.alert(
          'Nenhuma transação encontrada',
          'Não conseguimos identificar transações válidas no formato do arquivo selecionado. Verifique se é um arquivo OFX ou CSV bancário padrão.'
        );
      }

      setParsedItems(items);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao ler arquivo';
      Alert.alert('Erro ao importar arquivo', msg);
    } finally {
      setIsLoadingFile(false);
    }
  };

  const confirmImport = async () => {
    if (itemsToImport.length === 0 || !selectedCategory) return;

    try {
      setIsImporting(true);
      const result = await importBankTransactions(itemsToImport, {
        categoryId: selectedCategory.id,
        categoryName: selectedCategory.name,
        categoryIcon: selectedCategory.icon,
        categoryColor: selectedCategory.color,
        paymentMethodId: selectedPaymentMethod?.id,
        paymentMethodName: selectedPaymentMethod?.name,
        creditCardId: selectedCard?.id,
      });

      Alert.alert(
        'Importação Concluída! 🎉',
        `${result.importedCount} novas transações importadas com sucesso.${
          result.duplicateCount > 0
            ? `\n${result.duplicateCount} transações duplicadas foram ignoradas automaticamente.`
            : ''
        }`,
        [
          {
            text: 'OK',
            onPress: () => router.back(),
          },
        ]
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao salvar transações';
      Alert.alert('Nada foi importado', `${msg}\nO extrato não foi gravado pela metade: tente de novo.`);
    } finally {
      setIsImporting(false);
    }
  };

  /** Trava síncrona: dois toques no mesmo frame não importam o lote duas vezes. */
  const handleConfirmImport = () => {
    void runWithPressLock(importLock, confirmImport);
  };

  const totalAmount = itemsToImport.reduce((acc, it) => acc + it.amount, 0);

  return {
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
    hasCards: activeCards.length > 0,
    activePicker,
    setActivePicker,
    setSelectedCategoryId,
    setSelectedPaymentMethodId,
    setSelectedCardId,
    handlePickDocument,
    handleConfirmImport,
  };
}
