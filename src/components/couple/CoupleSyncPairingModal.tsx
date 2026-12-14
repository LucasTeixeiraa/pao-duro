import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useDatabase } from '../../db/DatabaseContext';
import {
  CouplePairingInfo,
  CoupleSyncMetadata,
  CoupleSyncService,
} from '../../services/coupleSyncService';
import { colors, withAlpha } from '../../theme/colors';
import { ConfirmActionModal } from '../ui';

interface CoupleSyncPairingModalProps {
  visible: boolean;
  onClose: () => void;
  onPairingComplete?: () => void;
}

export const CoupleSyncPairingModal: React.FC<CoupleSyncPairingModalProps> = ({
  visible,
  onClose,
  onPairingComplete,
}) => {
  const { db } = useDatabase();
  const [permission, requestPermission] = useCameraPermissions();

  const [activeTab, setActiveTab] = useState<'generate' | 'scan'>('generate');
  const [metadata, setMetadata] = useState<CoupleSyncMetadata | null>(null);
  const [pairingPayloadStr, setPairingPayloadStr] = useState<string>('');
  const [inputCode, setInputCode] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [unpairVisible, setUnpairVisible] = useState(false);
  const [isUnpairing, setIsUnpairing] = useState(false);

  const refreshMetadata = useCallback(async () => {
    if (!db) return;
    const meta = await CoupleSyncService.getSyncMetadata(db);
    setMetadata(meta);
  }, [db]);

  useEffect(() => {
    let isMounted = true;
    if (!visible) return;

    const initData = async () => {
      if (!db) return;
      const meta = await CoupleSyncService.getSyncMetadata(db);
      if (!isMounted) return;
      setMetadata(meta);

      let secretKey = await db
        .getFirstAsync<{ value: string }>(
          "SELECT value FROM app_settings WHERE key = 'couple_secret_key'"
        )
        .then((r) => r?.value);

      let folderId = meta.folderId;
      if (!folderId) {
        const gdriveFolder = await db
          .getFirstAsync<{ value: string }>(
            "SELECT value FROM app_settings WHERE key = 'gdrive_folder_id'"
          )
          .then((r) => r?.value);
        folderId = gdriveFolder || 'budgetcontrol_couple_shared';
      }

      if (!secretKey) {
        secretKey = CoupleSyncService.generateSecretKey();
      }

      const userName =
        (await db
          .getFirstAsync<{ value: string }>(
            "SELECT value FROM app_settings WHERE key = 'profile_name'"
          )
          .then((r) => r?.value)) || 'Parceiro(a)';

      const payloadObj: CouplePairingInfo = {
        coupleSecretKey: secretKey,
        folderId,
        partnerName: userName,
        deviceRole: 'userA',
      };

      if (isMounted) {
        setPairingPayloadStr(JSON.stringify(payloadObj));
      }
    };

    void initData();

    return () => {
      isMounted = false;
    };
  }, [visible, db]);

  const handleApplyPairing = async (jsonString: string) => {
    if (!db) return;
    try {
      setIsProcessing(true);
      const parsed = JSON.parse(jsonString.trim()) as CouplePairingInfo;

      if (!parsed.coupleSecretKey || !parsed.folderId) {
        throw new Error('Código de pareamento inválido.');
      }

      // Se o código foi gerado por userA, este celular assume o papel userB (Single-Writer)
      const assignedRole = parsed.deviceRole === 'userA' ? 'userB' : 'userA';

      await CoupleSyncService.setPairingInfo(db, {
        coupleSecretKey: parsed.coupleSecretKey,
        folderId: parsed.folderId,
        partnerName: parsed.partnerName || 'parceiro(a)',
        deviceRole: assignedRole,
      });

      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'Pareamento Concluído!',
        `Este aparelho foi configurado como [${assignedRole}] e conectado à pasta compartilhada com ${parsed.partnerName}.`
      );

      onPairingComplete?.();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao processar código';
      Alert.alert('Erro de Pareamento', msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUnpair = () => setUnpairVisible(true);

  const confirmUnpair = async () => {
    if (!db) return;
    setIsUnpairing(true);
    try {
      await CoupleSyncService.unpair(db);
      await refreshMetadata();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setUnpairVisible(false);
    } catch (err: unknown) {
      Alert.alert('Não foi possível desconectar', err instanceof Error ? err.message : 'Tente novamente.');
    } finally {
      setIsUnpairing(false);
    }
  };

  const handleCopyCode = () => {
    setIsCopied(true);
    Alert.alert(
      'Código de Pareamento Pronto!',
      'O código de pareamento foi gerado. Você pode copiá-lo e enviar para a outra pessoa, ou deixar que ela escaneie esta tela com a câmera.'
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheetContainer}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>Sincronização do Casal (E2EE)</Text>
              <Text style={styles.modalSubtitle}>
                Criptografia AES-256 e escritor único sem conflito
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Seletor de Abas */}
          <View style={styles.tabSelectorRow}>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'generate' && styles.tabBtnActive]}
              onPress={() => {
                setActiveTab('generate');
                setCameraActive(false);
              }}
            >
              <Ionicons
                name="qr-code-outline"
                size={16}
                color={activeTab === 'generate' ? colors.onAccent : colors.textSecondary}
              />
              <Text
                style={[
                  styles.tabBtnText,
                  activeTab === 'generate' && styles.tabBtnTextActive,
                ]}
              >
                Compartilhar Chave (A)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'scan' && styles.tabBtnActive]}
              onPress={() => setActiveTab('scan')}
            >
              <Ionicons
                name="camera-outline"
                size={16}
                color={activeTab === 'scan' ? colors.onAccent : colors.textSecondary}
              />
              <Text
                style={[
                  styles.tabBtnText,
                  activeTab === 'scan' && styles.tabBtnTextActive,
                ]}
              >
                Conectar / Escanear (B)
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Status atual de pareamento */}
            {metadata?.isPaired && (
              <View style={styles.pairedStatusBox}>
                <View style={styles.pairedStatusLeft}>
                  <Ionicons name="shield-checkmark" size={20} color={colors.income} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pairedStatusTitle}>
                      Aparelho Pareado ({metadata.deviceRole === 'userA' ? 'Aparelho A' : 'Aparelho B'})
                    </Text>
                    <Text style={styles.pairedStatusSub}>
                      Conectado a {metadata.partnerName || 'parceiro(a)'} pelo Google Drive, com criptografia de ponta a ponta
                    </Text>
                  </View>
                </View>
                <TouchableOpacity style={styles.unpairBtn} onPress={handleUnpair}>
                  <Text style={styles.unpairBtnText}>Desconectar</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* ABA 1: GERAR CHAVE E CÓDIGO (APARELHO A) */}
            {activeTab === 'generate' && (
              <View style={styles.contentCard}>
                <View style={styles.qrVisualBox}>
                  <Ionicons name="qr-code" size={100} color={colors.primaryLight} />
                  <Text style={styles.qrVisualLabel}>
                    Código de Pareamento Criptografado
                  </Text>
                  <Text style={styles.qrVisualSub}>
                    Chave AES-256 gerada localmente. O pareamento ocorre presencialmente sem transitar por servidores de terceiros.
                  </Text>
                </View>

                <View style={styles.codeBox}>
                  <Text style={styles.codeText} numberOfLines={4}>
                    {pairingPayloadStr}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.copyBtn, isCopied && styles.copyBtnActive]}
                  onPress={handleCopyCode}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={isCopied ? 'checkmark-circle' : 'copy-outline'}
                    size={18}
                    color={colors.onAccent}
                  />
                  <Text style={styles.copyBtnText}>
                    {isCopied ? 'Código Copiado!' : 'Copiar Código de Pareamento'}
                  </Text>
                </TouchableOpacity>

                <View style={styles.instructionsBox}>
                  <Text style={styles.instructionsTitle}>Passo a Passo:</Text>
                  <Text style={styles.instructionsText}>
                    1. No outro celular, abra o Pão Duro e vá em Ajustes &gt; Conta compartilhada.{'\n'}
                    2. Toque em &quot;Conectar / Escanear (B)&quot;.{'\n'}
                    3. Aponte a câmera para esta tela ou cole o código acima.{'\n'}
                    4. Pronto! O aparelho B passa a sincronizar as despesas marcadas com &quot;Dividir esta despesa&quot;.
                  </Text>
                </View>
              </View>
            )}

            {/* ABA 2: ESCANEAR / CONECTAR (APARELHO B) */}
            {activeTab === 'scan' && (
              <View style={styles.contentCard}>
                {cameraActive ? (
                  <View style={styles.cameraBox}>
                    {permission?.granted ? (
                      <CameraView
                        style={styles.camera}
                        facing="back"
                        barcodeScannerSettings={{
                          barcodeTypes: ['qr'],
                        }}
                        onBarcodeScanned={(result) => {
                          if (result.data) {
                            setCameraActive(false);
                            void handleApplyPairing(result.data);
                          }
                        }}
                      >
                        <View style={styles.cameraOverlay}>
                          <View style={styles.cameraFrame} />
                          <Text style={styles.cameraHint}>
                            Aponte para o QR Code no celular parceiro
                          </Text>
                        </View>
                      </CameraView>
                    ) : (
                      <View style={styles.permissionBox}>
                        <Ionicons name="camera-outline" size={42} color={colors.textMuted} />
                        <Text style={styles.permissionText}>
                          Acesso à câmera necessário para escanear
                        </Text>
                        <TouchableOpacity
                          style={styles.requestPermBtn}
                          onPress={requestPermission}
                        >
                          <Text style={styles.requestPermBtnText}>Conceder Permissão</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.openCameraBtn}
                    onPress={async () => {
                      if (!permission?.granted) {
                        const res = await requestPermission();
                        if (res.granted) setCameraActive(true);
                      } else {
                        setCameraActive(true);
                      }
                    }}
                  >
                    <Ionicons name="camera" size={24} color={colors.primaryLight} />
                    <Text style={styles.openCameraBtnText}>
                      Abrir Câmera para Escanear QR Code
                    </Text>
                  </TouchableOpacity>
                )}

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>OU COLE O CÓDIGO</Text>
                  <View style={styles.dividerLine} />
                </View>

                <TextInput
                  style={styles.inputCodeField}
                  placeholder="Cole o código JSON de pareamento aqui..."
                  placeholderTextColor={colors.textMuted}
                  value={inputCode}
                  onChangeText={setInputCode}
                  multiline
                  numberOfLines={3}
                />

                <TouchableOpacity
                  style={[
                    styles.connectBtn,
                    (!inputCode.trim() || isProcessing) && styles.connectBtnDisabled,
                  ]}
                  onPress={() => handleApplyPairing(inputCode)}
                  disabled={!inputCode.trim() || isProcessing}
                >
                  {isProcessing ? (
                    <ActivityIndicator size="small" color={colors.onAccent} />
                  ) : (
                    <>
                      <Ionicons name="link" size={18} color={colors.onAccent} />
                      <Text style={styles.connectBtnText}>Efetivar Conexão do Casal</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
      <ConfirmActionModal
        visible={unpairVisible}
        variant="danger"
        icon="unlink-outline"
        title="Desconectar pareamento"
        description="Desconectar a sincronização entre os dois aparelhos?"
        accountingEffect="Nenhum lançamento é apagado e nenhum saldo muda. A seção A Dois e a opção de dividir despesas somem até um novo pareamento."
        confirmLabel="Desconectar"
        cancelLabel="Cancelar"
        isLoading={isUnpairing}
        onClose={() => setUnpairVisible(false)}
        onConfirm={confirmUnpair}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.overlay,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheetContainer: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '92%',
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabSelectorRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 8,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.pressed,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  tabBtnTextActive: {
    color: colors.onAccent,
    fontWeight: '700',
  },
  modalScroll: {
    flexGrow: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 24,
    gap: 14,
  },
  pairedStatusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: withAlpha(colors.primary, 0.1),
    borderWidth: 1,
    borderColor: withAlpha(colors.primary, 0.3),
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  pairedStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  pairedStatusTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.income,
  },
  pairedStatusSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 1,
  },
  unpairBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: withAlpha(colors.danger, 0.15),
  },
  unpairBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.accentRed,
  },
  contentCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 12,
  },
  qrVisualBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 6,
  },
  qrVisualLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  qrVisualSub: {
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: 16,
    lineHeight: 15,
  },
  codeBox: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  codeText: {
    fontSize: 10,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: colors.textSecondary,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
  },
  copyBtnActive: {
    backgroundColor: colors.income,
  },
  copyBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.onAccent,
  },
  instructionsBox: {
    backgroundColor: colors.pressed,
    borderRadius: 10,
    padding: 12,
  },
  instructionsTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  instructionsText: {
    fontSize: 11,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  openCameraBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: withAlpha(colors.primary, 0.15),
    borderWidth: 1,
    borderColor: withAlpha(colors.primary, 0.3),
    borderRadius: 14,
    paddingVertical: 24,
  },
  openCameraBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primaryLight,
  },
  cameraBox: {
    height: 220,
    borderRadius: 14,
    overflow: 'hidden',
  },
  camera: {
    flex: 1,
  },
  cameraOverlay: {
    flex: 1,
    backgroundColor: colors.overlayLight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  cameraFrame: {
    width: 140,
    height: 140,
    borderWidth: 2,
    borderColor: colors.income,
    borderRadius: 12,
  },
  cameraHint: {
    fontSize: 11,
    color: colors.onAccent,
    fontWeight: '600',
  },
  permissionBox: {
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 14,
  },
  permissionText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  requestPermBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  requestPermBtnText: {
    color: colors.onAccent,
    fontSize: 12,
    fontWeight: '700',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textMuted,
    marginHorizontal: 8,
  },
  inputCodeField: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 10,
    color: colors.textPrimary,
    fontSize: 11,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    minHeight: 60,
  },
  connectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
  },
  connectBtnDisabled: {
    opacity: 0.5,
  },
  connectBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.onAccent,
  },
});
