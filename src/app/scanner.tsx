import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScannedReceipt, ScannerResultCard } from '../components/scanner/ScannerResultCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { useFinancial } from '../context/FinancialContext';
import { saveReceiptLocally } from '../services/receipts';
import { colors } from '../theme/colors';
import { formatCurrency, getTodayDateTimeString, maskValue } from '../utils/formatters';

export default function ScannerScreen() {
  const router = useRouter();
  const { categories, paymentMethods, addTransaction, isPrivacyMode } = useFinancial();

  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  // Timer da simulação do OCR: cancelado se a tela fechar antes de terminar
  const ocrTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (ocrTimer.current) clearTimeout(ocrTimer.current);
  }, []);
  const [extractedData, setExtractedData] = useState<ScannedReceipt | null>(null);

  const handleSimulateOCR = async (receiptUri?: string) => {
    setIsProcessing(true);

    // Simula o processamento do OCR inteligente
    if (ocrTimer.current) clearTimeout(ocrTimer.current);
    ocrTimer.current = setTimeout(() => {
      ocrTimer.current = null;
      // Valores realistas simulados de cupom fiscal de supermercado / restaurante
      const randomAmounts = [38.5, 64.9, 112.4, 45.0, 89.9];
      const randomNames = [
        'Supermercado Pão de Açúcar',
        'Drogaria São Paulo',
        'Posto Ipiranga',
        'Padaria Bella Paulista',
        'Restaurante Outback',
      ];
      const idx = Math.floor(Math.random() * randomAmounts.length);

      setExtractedData({
        title: randomNames[idx],
        amount: randomAmounts[idx],
        date: getTodayDateTimeString(),
        categoryName: idx === 1 ? 'Saúde & Cuidados' : idx === 2 ? 'Transporte' : 'Alimentação',
        receiptUri,
      });
      setIsProcessing(false);
    }, 1400);
  };

  const handleTakePicture = async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      const localUri = photo?.uri
        ? await saveReceiptLocally(photo.uri).catch(() => undefined)
        : undefined;
      await handleSimulateOCR(localUri);
    } catch {
      await handleSimulateOCR();
    }
  };

  const handlePickFromGallery = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (!result.canceled) {
      const assetUri = result.assets?.[0]?.uri;
      const localUri = assetUri
        ? await saveReceiptLocally(assetUri).catch(() => undefined)
        : undefined;
      await handleSimulateOCR(localUri);
    }
  };

  const handleConfirmTransaction = async () => {
    if (!extractedData) return;

    const matchedCategory =
      categories.find((c) => c.name === extractedData.categoryName) ||
      categories[0];

    const defaultPM =
      paymentMethods.find((p) => p.isFavorite) || paymentMethods[0];

    await addTransaction({
      title: extractedData.title,
      amount: extractedData.amount,
      date: extractedData.date,
      classification: matchedCategory?.classification || 'despesa_variavel',
      categoryId: matchedCategory?.id || 'cat-1',
      categoryName: matchedCategory?.name || 'Alimentação',
      categoryIcon: matchedCategory?.icon || 'restaurant',
      categoryColor: matchedCategory?.color || colors.primary,
      paymentMethodId: defaultPM?.id,
      paymentMethodName: defaultPM?.name,
      receiptUri: extractedData.receiptUri,
    });

    Alert.alert(
      'Lançamento Registrado!',
      `Despesa de ${maskValue(formatCurrency(extractedData.amount), isPrivacyMode)} salva com sucesso.`,
      [{ text: 'OK', onPress: () => router.back() }]
    );
  };

  return (
    <ScreenContainer scrollable={false} contentContainerStyle={{ flex: 1, paddingHorizontal: 0 }}>
      {/* Header */}
      <View style={styles.topHeader}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.screenTitle}>Scanner de Cupom Fiscal</Text>
        <View style={{ width: 36 }} />
      </View>

      {!extractedData ? (
        <View style={styles.cameraWrapper}>
          {permission?.granted ? (
            <CameraView ref={cameraRef} style={styles.cameraView} facing="back">
              {/* Moldura de mira do cupom fiscal */}
              <View style={styles.overlay}>
                <View style={styles.scanFrame}>
                  <View style={[styles.corner, styles.cornerTL]} />
                  <View style={[styles.corner, styles.cornerTR]} />
                  <View style={[styles.corner, styles.cornerBL]} />
                  <View style={[styles.corner, styles.cornerBR]} />
                </View>
                <Text style={styles.guideText}>
                  Aponte a câmera para o QR Code ou total do cupom
                </Text>
              </View>
            </CameraView>
          ) : (
            <View style={styles.permissionBox}>
              <Ionicons name="camera-outline" size={54} color={colors.textMuted} />
              <Text style={styles.permissionTitle}>Permissão de Câmera</Text>
              <Text style={styles.permissionSubtitle}>
                Precisamos de acesso à câmera para ler seus comprovantes fiscais.
              </Text>
              <TouchableOpacity
                style={styles.permissionBtn}
                onPress={requestPermission}
              >
                <Text style={styles.permissionBtnText}>Conceder Permissão</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Barra inferior de controles da câmera */}
          <View style={styles.controlsBar}>
            <TouchableOpacity
              style={styles.galleryBtn}
              onPress={handlePickFromGallery}
            >
              <Ionicons name="images-outline" size={24} color={colors.onAccent} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.captureBtn}
              onPress={handleTakePicture}
              disabled={isProcessing}
            >
              {isProcessing ? (
                <ActivityIndicator color={colors.primary} size="large" />
              ) : (
                <View style={styles.captureInner} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.galleryBtn}
              onPress={() => handleSimulateOCR()}
            >
              <Ionicons name="flash-outline" size={24} color={colors.onAccent} />
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        /* Card com os dados extraídos pelo OCR */
        <ScannerResultCard
          extractedData={extractedData}
          setExtractedData={setExtractedData}
          onConfirm={handleConfirmTransaction}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  cameraWrapper: {
    flex: 1,
    backgroundColor: colors.shadow,
  },
  cameraView: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    backgroundColor: colors.overlayLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanFrame: {
    width: 270,
    height: 380,
    position: 'relative',
    borderRadius: 16,
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: colors.primaryLight,
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 12,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 12,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 12,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 12,
  },
  guideText: {
    color: colors.onAccent,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 22,
    textAlign: 'center',
  },
  controlsBar: {
    height: 100,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  galleryBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.onAccent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: colors.primary,
  },
  captureInner: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.primary,
  },
  permissionBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  permissionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  permissionSubtitle: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  permissionBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 14,
    marginTop: 8,
  },
  permissionBtnText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
});
