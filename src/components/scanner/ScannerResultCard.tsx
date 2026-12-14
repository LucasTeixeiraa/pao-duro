import React from 'react';
import { Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, withAlpha } from '../../theme/colors';

export interface ScannedReceipt {
  title: string;
  amount: number;
  date: string;
  categoryName: string;
  receiptUri?: string;
}

interface ScannerResultCardProps {
  extractedData: ScannedReceipt;
  setExtractedData: React.Dispatch<React.SetStateAction<ScannedReceipt | null>>;
  onConfirm: () => void;
}

/** Cartão com os dados lidos do cupom, editáveis antes de salvar o gasto. */
export const ScannerResultCard: React.FC<ScannerResultCardProps> = ({
  extractedData,
  setExtractedData,
  onConfirm,
}) => (
  <View style={styles.resultContainer}>
    <View style={styles.resultCard}>
      <View style={styles.resultSuccessBadge}>
        <Ionicons name="checkmark-circle" size={18} color={colors.income} />
        <Text style={styles.resultSuccessText}>Cupom lido com sucesso!</Text>
      </View>

      {extractedData.receiptUri && (
        <View style={styles.receiptPreviewRow}>
          <Image
            source={{ uri: extractedData.receiptUri }}
            style={styles.receiptThumb}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.receiptSavedTitle}>
              Comprovante Anexado
            </Text>
            <Text style={styles.receiptSavedHint}>
              Será salvo localmente junto ao lançamento.
            </Text>
          </View>
        </View>
      )}

      <Text style={styles.fieldLabel}>Estabelecimento</Text>
      <TextInput
        style={styles.fieldInput}
        value={extractedData.title}
        onChangeText={(t) =>
          setExtractedData((prev) => (prev ? { ...prev, title: t } : null))
        }
      />

      <Text style={styles.fieldLabel}>Valor Extraído (R$)</Text>
      <TextInput
        style={styles.fieldInput}
        value={extractedData.amount.toFixed(2)}
        keyboardType="numeric"
        onChangeText={(t) =>
          setExtractedData((prev) =>
            prev ? { ...prev, amount: parseFloat(t) || 0 } : null
          )
        }
      />

      <Text style={styles.fieldLabel}>Categoria Sugerida</Text>
      <TextInput
        style={styles.fieldInput}
        value={extractedData.categoryName}
        onChangeText={(t) =>
          setExtractedData((prev) =>
            prev ? { ...prev, categoryName: t } : null
          )
        }
      />

      <View style={styles.confirmActionsRow}>
        <TouchableOpacity
          style={styles.retakeBtn}
          onPress={() => setExtractedData(null)}
        >
          <Text style={styles.retakeBtnText}>Escanear Outro</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.confirmBtn}
          onPress={onConfirm}
        >
          <Ionicons name="checkmark" size={18} color={colors.onAccent} />
          <Text style={styles.confirmBtnText}>Salvar Gasto</Text>
        </TouchableOpacity>
      </View>
    </View>
  </View>
);

const styles = StyleSheet.create({
  resultContainer: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  resultCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.border,
  },
  resultSuccessBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: withAlpha(colors.primary, 0.15),
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignSelf: 'flex-start',
    marginBottom: 16,
  },
  resultSuccessText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.income,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 10,
    marginBottom: 6,
  },
  fieldInput: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    borderWidth: 1,
    borderColor: colors.border,
  },
  confirmActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 22,
  },
  retakeBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  retakeBtnText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  confirmBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: colors.primary,
  },
  confirmBtnText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
  receiptPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    padding: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  receiptThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: colors.background,
  },
  receiptSavedTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.income,
  },
  receiptSavedHint: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 1,
  },
});
