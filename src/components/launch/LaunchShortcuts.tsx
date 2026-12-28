import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { useDatabase } from '../../db/DatabaseContext';
import { TransactionRepository } from '../../db/repositories';
import { LaunchForm } from '../../hooks/useLaunchForm';
import { useReceiptCamera } from '../../hooks/useReceiptCamera';
import { useVoiceLaunch } from '../../hooks/useVoiceLaunch';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { Transaction } from '../../types';
import { toCents } from '../../utils/currencyMath';
import { addDaysToDateString, formatCurrency, getTodayDateString, maskValue } from '../../utils/formatters';
import { Chip } from '../ui';

/** Janela usada para descobrir os lançamentos favoritos (mais repetidos). */
const FAVORITES_WINDOW_DAYS = 90;

/**
 * Atalhos do topo do Lançar: "Repetir último" e os favoritos (combinações mais
 * repetidas nos últimos 90 dias). Um toque preenche tipo, título, categoria,
 * subcategoria, forma de pagamento e valor; a data continua "agora".
 */
export const LaunchShortcuts: React.FC<{ form: LaunchForm; compact?: boolean }> = ({ form, compact = false }) => {
  const { db } = useDatabase();
  const { allCategories, paymentMethods, isPrivacyMode, transactionsVersion, isLoading } = useFinancial();
  const [last, setLast] = useState<Transaction | null>(null);
  const [frequent, setFrequent] = useState<Transaction[]>([]);
  const camera = useReceiptCamera();
  const voice = useVoiceLaunch(form);

  // Atalho "Lançar por voz" do ícone ou do widget (?voice=1): começa o ditado uma vez e limpa o
  // parâmetro, para que o próximo toque no atalho dispare de novo
  const { voice: voiceParam, receipt: receiptParam } = useLocalSearchParams<{ voice?: string; receipt?: string }>();
  const voiceStarted = useRef(false);
  const { available: voiceAvailable, speak } = voice;
  useEffect(() => {
    if (voiceParam !== '1') {
      voiceStarted.current = false;
      return;
    }
    if (isLoading || !voiceAvailable || voiceStarted.current) return;
    voiceStarted.current = true;
    router.setParams({ voice: undefined });
    void speak();
  }, [voiceParam, isLoading, voiceAvailable, speak]);

  // Widget "Lançar rápido" › Cupom (?receipt=1): abre a câmera, do mesmo jeito
  const receiptStarted = useRef(false);
  const { available: cameraAvailable, capture } = camera;
  useEffect(() => {
    if (receiptParam !== '1') {
      receiptStarted.current = false;
      return;
    }
    if (isLoading || !cameraAvailable || receiptStarted.current) return;
    receiptStarted.current = true;
    router.setParams({ receipt: undefined });
    void capture();
  }, [receiptParam, isLoading, cameraAvailable, capture]);

  const load = useCallback(() => {
    if (!db) return;
    let alive = true;
    const since = addDaysToDateString(getTodayDateString(), -FAVORITES_WINDOW_DAYS);
    TransactionRepository.getLaunchTemplates(db, since)
      .then((res) => {
        if (!alive) return;
        setLast(res.last);
        setFrequent(res.frequent);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [db]);
  // Relê ao entrar na aba e depois de cada lançamento salvo
  useFocusEffect(load);
  useEffect(() => load(), [load, transactionsVersion]);

  const {
    selectClassification,
    selectCategory,
    setSelectedSubcategory,
    selectPaymentMethod,
    setTitle,
    setCents,
    applySharedTemplate,
  } = form;

  const apply = (tx: Transaction) => {
    void Haptics.selectionAsync();
    selectClassification(tx.classification);
    const category = allCategories.find((c) => c.id === tx.categoryId && c.isActive !== false);
    if (category) {
      selectCategory(category);
      if (tx.subcategory && category.subcategories.includes(tx.subcategory)) {
        setSelectedSubcategory(tx.subcategory);
      }
    }
    const method =
      paymentMethods.find((p) => p.id === tx.paymentMethodId) ??
      paymentMethods.find((p) => p.name === tx.paymentMethodName);
    if (method) selectPaymentMethod(method.id);
    setTitle(tx.title);
    setCents(toCents(tx.amount));
    // Mantém o rateio original: individual continua individual
    applySharedTemplate(Boolean(tx.isShared), tx.customMyWeightPct, tx.houseFunding);
  };

  // No máximo 3 favoritos: com quebra de linha, mais que isso empurra o formulário
  // Com o teclado aberto (compacto) ficam só cupom e "Repetir último", numa linha
  const favorites = compact ? [] : frequent.filter((tx) => tx.id !== last?.id).slice(0, 3);
  if (!last && favorites.length === 0 && !camera.available && !voice.available) return null;

  const label = (tx: Transaction) =>
    `${tx.houseFunding ? 'Casa · ' : tx.isShared ? 'A dois · ' : ''}${tx.title} · ${maskValue(formatCurrency(Math.abs(tx.amount)), isPrivacyMode)}`;

  return (
    // Quebra linha em vez de rolar para o lado: nenhum atalho fica escondido/cortado
    <View style={[styles.row, compact && styles.compactRow]} accessibilityLabel="Atalhos de lançamento">
      {voice.available ? (
        <Chip label="Falar" icon="mic-outline" color={colors.primary} onPress={() => void voice.speak()} />
      ) : null}
      {camera.available ? (
        <Chip
          label={camera.reading ? 'Lendo cupom…' : 'Fotografar cupom'}
          icon="camera-outline"
          color={colors.primary}
          onPress={() => void camera.capture()}
        />
      ) : null}
      {last ? (
        <Chip label={compact ? 'Repetir último' : `Repetir último · ${label(last)}`} icon="repeat" color={colors.secondary} onPress={() => apply(last)} />
      ) : null}
      {favorites.map((tx) => (
        <Chip key={tx.id} label={label(tx)} icon="star-outline" color={colors.warning} onPress={() => apply(tx)} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
  compactRow: { flexWrap: 'nowrap', marginBottom: spacing[2] },
});
