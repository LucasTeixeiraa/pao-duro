import React, { useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { saveReceiptLocally } from '../services/receipts';
import { ConfirmActionModal } from './ui';
import { colors, withAlpha } from '../theme/colors';

interface ReceiptAttachmentBoxProps {
  receiptUri?: string;
  onChangeReceipt: (uri?: string) => void;
  /** Quando dentro de outro Modal, evita abrir segundo Modal de preview aninhado */
  inlinePreview?: boolean;
}

export const ReceiptAttachmentBox: React.FC<ReceiptAttachmentBoxProps> = ({
  receiptUri,
  onChangeReceipt,
  inlinePreview = false,
}) => {
  const [isPreviewVisible, setIsPreviewVisible] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const handlePickFromGallery = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
      });
      if (!result.canceled && result.assets && result.assets[0]?.uri) {
        const localUri = await saveReceiptLocally(result.assets[0].uri);
        onChangeReceipt(localUri);
      }
    } catch {
      Alert.alert('Erro', 'Não foi possível selecionar a imagem.');
    }
  };

  const handleTakePhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permissão necessária',
          'Permita o acesso à câmera para fotografar o comprovante.'
        );
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.7,
      });
      if (!result.canceled && result.assets && result.assets[0]?.uri) {
        const localUri = await saveReceiptLocally(result.assets[0].uri);
        onChangeReceipt(localUri);
      }
    } catch {
      Alert.alert('Erro', 'Não foi possível capturar a foto do comprovante.');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Comprovante / Recibo (Local)</Text>

      {receiptUri ? (
        <View style={styles.previewRow}>
          <TouchableOpacity
            style={styles.thumbWrapper}
            onPress={() => setIsPreviewVisible((v) => !v)}
            activeOpacity={0.8}
          >
            <Image source={{ uri: receiptUri }} style={styles.thumb} />
          </TouchableOpacity>
          <View style={styles.attachedInfo}>
            <Text style={styles.attachedTitle}>Comprovante anexado</Text>
            <Text style={styles.attachedSub}>
              Salvo localmente apenas no seu dispositivo
            </Text>
            <View style={styles.attachedActions}>
              <TouchableOpacity
                style={styles.actionChip}
                onPress={() => setIsPreviewVisible(true)}
              >
                <Ionicons
                  name="eye-outline"
                  size={13}
                  color={colors.primaryLight}
                />
                <Text style={styles.actionChipText}>Visualizar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionChip, styles.removeChip]}
                onPress={() => setConfirmRemove(true)}
                accessibilityRole="button"
                accessibilityLabel="Remover comprovante"
              >
                <Ionicons
                  name="trash-outline"
                  size={13}
                  color={colors.accentRed}
                />
                <Text style={[styles.actionChipText, { color: colors.accentRed }]}>
                  Remover
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.buttonsRow}>
          <TouchableOpacity
            style={styles.pickBtn}
            onPress={() => void handleTakePhoto()}
            activeOpacity={0.75}
          >
            <Ionicons
              name="camera-outline"
              size={16}
              color={colors.primaryLight}
            />
            <Text style={styles.pickBtnText}>Tirar Foto</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.pickBtn}
            onPress={() => void handlePickFromGallery()}
            activeOpacity={0.75}
          >
            <Ionicons
              name="image-outline"
              size={16}
              color={colors.primaryLight}
            />
            <Text style={styles.pickBtnText}>Galeria</Text>
          </TouchableOpacity>
        </View>
      )}

      {inlinePreview && isPreviewVisible && receiptUri ? (
        <View style={styles.inlineZoomBox}>
          <Image
            source={{ uri: receiptUri }}
            style={styles.inlineZoomImg}
            resizeMode="contain"
          />
          <TouchableOpacity
            style={styles.inlineZoomClose}
            onPress={() => setIsPreviewVisible(false)}
          >
            <Text style={styles.inlineZoomCloseText}>Fechar visualização</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {!inlinePreview && receiptUri ? (
        <Modal
          visible={isPreviewVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setIsPreviewVisible(false)}
        >
          <View style={styles.fullOverlay}>
            <TouchableOpacity
              style={styles.fullCloseBtn}
              onPress={() => setIsPreviewVisible(false)}
            >
              <Ionicons name="close" size={24} color={colors.onAccent} />
            </TouchableOpacity>
            <Image
              source={{ uri: receiptUri }}
              style={styles.fullImg}
              resizeMode="contain"
            />
          </View>
        </Modal>
      ) : null}

      <ConfirmActionModal
        visible={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        onConfirm={() => {
          setConfirmRemove(false);
          setIsPreviewVisible(false);
          onChangeReceipt(undefined);
        }}
        title="Remover comprovante?"
        description="A foto deixa de ficar ligada a este lançamento. A remoção só vale quando você salvar."
        confirmLabel="Remover"
        icon="document-attach-outline"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 8,
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 11,
  },
  pickBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 10,
    gap: 12,
  },
  thumbWrapper: {
    width: 58,
    height: 58,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  attachedInfo: {
    flex: 1,
  },
  attachedTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  attachedSub: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 1,
    marginBottom: 6,
  },
  attachedActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  removeChip: {
    backgroundColor: withAlpha(colors.danger, 0.14),
  },
  actionChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primaryLight,
  },
  inlineZoomBox: {
    marginTop: 10,
    backgroundColor: colors.shadow,
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
  },
  inlineZoomImg: {
    width: '100%',
    height: 240,
    borderRadius: 10,
  },
  inlineZoomClose: {
    marginTop: 8,
    paddingVertical: 6,
    paddingHorizontal: 14,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 10,
  },
  inlineZoomCloseText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  fullOverlay: {
    flex: 1,
    backgroundColor: withAlpha(colors.shadow, 0.92),
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  fullCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: withAlpha(colors.onAccent, 0.18),
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  fullImg: {
    width: '100%',
    height: '78%',
  },
});
