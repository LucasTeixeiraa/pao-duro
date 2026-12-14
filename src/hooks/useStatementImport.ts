import { useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { PickerOption } from '../components/OptionPickerModal';
import { useFinancial } from '../context/FinancialContext';
import {
  ParsedBankTransaction,
  parseCSV,
  parseOFX,
} from '../utils/bankStatementParser';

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
  const { categories, paymentMethods, importBankTransactions } = useFinancial();

  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedItems, setParsedItems] = useState<ParsedBankTransaction[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    categories[0]?.id || ''
  );
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState<
    string | undefined
  >(paymentMethods[0]?.id);
  const [activePicker, setActivePicker] = useState<'category' | 'payment' | null>(null);

  const selectedCategory =
    categories.find((c) => c.id === selectedCategoryId) || categories[0];
  const selectedPaymentMethod =
    paymentMethods.find((pm) => pm.id === selectedPaymentMethodId) ||
    paymentMethods[0];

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

  const handleConfirmImport = async () => {
    if (parsedItems.length === 0 || !selectedCategory) return;

    try {
      setIsImporting(true);
      const result = await importBankTransactions(
        parsedItems,
        selectedCategory.id,
        selectedCategory.name,
        selectedCategory.icon,
        selectedCategory.color,
        selectedPaymentMethod?.id,
        selectedPaymentMethod?.name
      );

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
      Alert.alert('Erro', msg);
    } finally {
      setIsImporting(false);
    }
  };

  const totalAmount = parsedItems.reduce((acc, it) => acc + it.amount, 0);

  return {
    router,
    isLoadingFile,
    isImporting,
    fileName,
    parsedItems,
    totalAmount,
    selectedCategory,
    selectedPaymentMethod,
    categoryOptions,
    paymentOptions,
    activePicker,
    setActivePicker,
    setSelectedCategoryId,
    setSelectedPaymentMethodId,
    handlePickDocument,
    handleConfirmImport,
  };
}
