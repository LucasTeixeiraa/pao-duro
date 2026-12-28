import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { ConfirmActionModal, InfoHelpButton } from '../ui';
import { PreUpdateCopyCard } from './PreUpdateCopyCard';
import { useFinancial } from '../../context/FinancialContext';
import { useDatabase } from '../../db/DatabaseContext';
import { AppSettingsRepository, SETTING_KEYS } from '../../db/repositories';
import {
  CloudBackupMetadata,
  formatBytes,
  GDRIVE_CONFIG,
  GoogleDriveService,
} from '../../services/googleDriveService';
import { describeGoogleAuthError, GoogleAuth } from '../../services/googleAuth';
import { colors, withAlpha } from '../../theme/colors';
import { formatDateBR, getTodayDateString } from '../../utils/formatters';

interface BackupModalProps {
  visible: boolean;
  onClose: () => void;
  initialTab?: 'export' | 'import';
}

interface PickedBackupFile {
  name: string;
  content: string;
  categoriesCount: number;
  transactionsCount: number;
}

const MAX_PREVIEW_CHARS = 20000;

export const BackupModal: React.FC<BackupModalProps> = ({
  visible,
  onClose,
  initialTab = 'export',
}) => {
  const { db } = useDatabase();
  const { exportBackupJSON, importBackupJSON, categories, transactions } =
    useFinancial();

  const [activeTab, setActiveTab] = useState<'export' | 'import'>(initialTab);
  const [exportedJson, setExportedJson] = useState('');
  const [importJsonText, setImportJsonText] = useState('');
  const [pickedFile, setPickedFile] = useState<PickedBackupFile | null>(null);
  // Restauração aguardando confirmação (substitui todos os dados atuais)
  const [pendingRestore, setPendingRestore] = useState<'local' | 'cloud' | null>(null);
  const cloudTokenRef = useRef<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isPickingFile, setIsPickingFile] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  // Estado do Google Drive
  const [cloudMeta, setCloudMeta] = useState<CloudBackupMetadata | null>(null);
  const [isCloudLoading, setIsCloudLoading] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const isCloudConnected = Boolean(cloudMeta?.connectedEmail);

  const loadCloudMeta = useCallback(async () => {
    if (!db) return;
    try {
      const meta = await GoogleDriveService.getCloudBackupMetadata(db);
      setCloudMeta(meta);
    } catch (e) {
      console.warn('Erro ao carregar metadados do Drive:', e);
    }
  }, [db]);

  useEffect(() => {
    let isMounted = true;
    if (!visible) return;

    const fetchMeta = async () => {
      if (!db) return;
      try {
        const meta = await GoogleDriveService.getCloudBackupMetadata(db);
        if (!isMounted) return;
        setCloudMeta(meta);
      } catch (e) {
        console.warn('Erro ao carregar metadados do Drive:', e);
      }
    };

    void fetchMeta();

    return () => {
      isMounted = false;
    };
  }, [visible, db]);

  const ensureExportedJson = async (): Promise<string> => {
    const json = await exportBackupJSON();
    setExportedJson(json);
    setIsCopied(false);
    return json;
  };

  const handleGenerateBackup = async () => {
    try {
      setIsExporting(true);
      await ensureExportedJson();
    } catch {
      Alert.alert('Erro', 'Não foi possível gerar o backup.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportAndShareFile = async () => {
    try {
      setIsExporting(true);
      const json = exportedJson || (await ensureExportedJson());
      const today = getTodayDateString();
      const filename = `backup-budgetcontrol-${today}.json`;
      const outFile = new File(Paths.cache, filename);
      outFile.create({ overwrite: true });
      outFile.write(json);

      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(outFile.uri, {
          mimeType: 'application/json',
          dialogTitle: 'Salvar backup (.json)',
          UTI: 'public.json',
        });
        // O Android não diz se a pessoa salvou: vale a data em que o arquivo saiu do app
        if (db) await AppSettingsRepository.set(db, SETTING_KEYS.lastFileBackupDate, new Date().toISOString());
      } else {
        Alert.alert('Backup salvo', `Arquivo gerado em:\n${outFile.uri}`);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao exportar arquivo .json.';
      Alert.alert('Não foi possível exportar', msg);
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopy = () => {
    setIsCopied(true);
    Alert.alert(
      'Backup pronto',
      exportedJson.length > MAX_PREVIEW_CHARS
        ? 'O backup completo é grande para copiar pelo campo de texto. Recomendamos usar o botão "Salvar arquivo (.json)" acima.'
        : 'O texto do backup em JSON foi exibido abaixo. Você pode selecionar e copiar ou salvar o arquivo .json.'
    );
  };

  const handlePickJsonFile = async () => {
    try {
      setIsPickingFile(true);
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      const content = await FileSystemLegacy.readAsStringAsync(asset.uri, {
        encoding: FileSystemLegacy.EncodingType.UTF8,
      });

      const parsed = JSON.parse(content.trim());
      if (
        !parsed ||
        !Array.isArray(parsed.categories) ||
        !Array.isArray(parsed.transactions)
      ) {
        Alert.alert(
          'Arquivo inválido',
          'O arquivo selecionado não está no formato JSON de backup do Pão Duro (categories e transactions obrigatórios).'
        );
        return;
      }

      setPickedFile({
        name: asset.name || 'backup.json',
        content: content.trim(),
        categoriesCount: parsed.categories.length,
        transactionsCount: parsed.transactions.length,
      });
      setImportJsonText('');
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível ler o arquivo JSON.';
      Alert.alert('Erro ao Ler Arquivo', msg);
    } finally {
      setIsPickingFile(false);
    }
  };

  const handleRestore = async () => {
    const payload = pickedFile ? pickedFile.content : importJsonText.trim();
    if (!payload) {
      Alert.alert(
        'Aviso',
        'Selecione um arquivo .json de backup ou cole o texto JSON abaixo.'
      );
      return;
    }

    setPendingRestore('local');
  };

  const runLocalRestore = async () => {
    const payload = pickedFile ? pickedFile.content : importJsonText.trim();
    try {
      setIsRestoring(true);
      const res = await importBackupJSON(payload);
      if (res.success) {
        setPendingRestore(null);
        Alert.alert('Sucesso', 'Dados restaurados com sucesso!');
        setImportJsonText('');
        setPickedFile(null);
        onClose();
      } else {
        setPendingRestore(null);
        Alert.alert('Falha na Restauração', res.error || 'JSON inválido.');
      }
    } finally {
      setIsRestoring(false);
    }
  };

  // Handlers do Google Drive
  const handleConnectGoogle = async () => {
    try {
      setIsConnecting(true);
      const email = await GoogleAuth.signIn();
      if (email) await loadCloudMeta();
    } catch (err: unknown) {
      Alert.alert('Não foi possível conectar', describeGoogleAuthError(err));
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    if (!db) return;
    await GoogleDriveService.disconnect(db);
    await loadCloudMeta();
  };

  const NOT_CONNECTED_MESSAGE =
    'Entre com sua conta Google para usar o backup em nuvem. O app só acessa os arquivos que ele mesmo cria no seu Drive.';

  const handleUploadCloudBackup = async () => {
    if (!db) return;
    const token = await GoogleDriveService.getAccessToken(db);
    if (!token) {
      Alert.alert('Google Drive desconectado', NOT_CONNECTED_MESSAGE);
      return;
    }

    try {
      setIsCloudLoading(true);
      const json = await ensureExportedJson();
      const res = await GoogleDriveService.uploadBackup(db, token, json);
      await loadCloudMeta();
      Alert.alert(
        'Backup na Nuvem Concluído! ☁️',
        `Arquivo salvo com sucesso na pasta "${GDRIVE_CONFIG.FOLDER_NAME}" no seu Google Drive.\n\nTamanho: ${formatBytes(res.sizeBytes)}.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar backup para nuvem.';
      Alert.alert('Falha no Backup do Drive', msg);
    } finally {
      setIsCloudLoading(false);
    }
  };

  const handleRestoreCloudBackup = async () => {
    if (!db) return;
    const token = await GoogleDriveService.getAccessToken(db);
    if (!token) {
      Alert.alert('Google Drive desconectado', NOT_CONNECTED_MESSAGE);
      return;
    }

    cloudTokenRef.current = token;
    setPendingRestore('cloud');
  };

  const runCloudRestore = async () => {
    const token = cloudTokenRef.current;
    if (!db || !token) return;
    try {
      setIsCloudLoading(true);
      const { content } = await GoogleDriveService.downloadLatestBackup(db, token);
      const res = await importBackupJSON(content);
      setPendingRestore(null);
      if (res.success) {
        Alert.alert('Sucesso! ☁️', 'Dados restaurados com sucesso do Google Drive.');
        onClose();
      } else {
        Alert.alert('Falha na Restauração', res.error || 'Arquivo na nuvem inválido.');
      }
    } catch (err: unknown) {
      setPendingRestore(null);
      const msg = err instanceof Error ? err.message : 'Erro ao restaurar do Drive.';
      Alert.alert('Falha no Download', msg);
    } finally {
      setIsCloudLoading(false);
    }
  };

  const previewJson =
    exportedJson.length > MAX_PREVIEW_CHARS
      ? `${exportedJson.slice(0, 4000)}\n\n... [prévia reduzida — use "Salvar arquivo (.json)" para exportar todas as linhas sem truncamento]`
      : exportedJson;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={styles.title}>Backup e restauração</Text>
              <Text style={styles.subtitle}>
                Nuvem (Google Drive) e Arquivo Local (.json)
              </Text>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <InfoHelpButton
                title="Backup no Google Drive"
                subtitle="Segurança, pasta visível e proteção de privacidade"
                steps={[
                  {
                    title: 'Pasta visível no Drive',
                    description: `Os backups são salvos na pasta "${GDRIVE_CONFIG.FOLDER_NAME}" na raiz do seu Google Drive para fácil acesso.`,
                  },
                  {
                    title: 'Escopo Restrito (drive.file)',
                    description:
                      'O aplicativo só possui permissão para ler e gravar os arquivos criados por ele mesmo.',
                  },
                  {
                    title: 'Privacidade Total (Zero Fotos)',
                    description:
                      'Fotos e comprovantes locais não trafegam na nuvem. Apenas os dados estruturados de contas, lançamentos e metas são exportados.',
                  },
                  {
                    title: 'Restaurar',
                    description:
                      'Baixe e restaure o backup mais recente em qualquer outro aparelho conectado à mesma conta Google.',
                  },
                ]}
                note="Você também pode salvar o arquivo .json diretamente no celular ou compartilhar via WhatsApp."
              />

              <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Abas Exportar / Importar */}
          <View style={styles.tabsRow}>
            <TouchableOpacity
              style={[
                styles.tabBtn,
                activeTab === 'export' && styles.tabBtnActive,
              ]}
              onPress={() => {
                setActiveTab('export');
                if (!exportedJson) void handleGenerateBackup();
              }}
            >
              <Ionicons
                name="cloud-upload-outline"
                size={16}
                color={
                  activeTab === 'export' ? colors.primaryLight : colors.textMuted
                }
              />
              <Text
                style={[
                  styles.tabBtnText,
                  activeTab === 'export' && styles.tabBtnTextActive,
                ]}
              >
                Fazer Backup
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.tabBtn,
                activeTab === 'import' && styles.tabBtnActive,
              ]}
              onPress={() => setActiveTab('import')}
            >
              <Ionicons
                name="cloud-download-outline"
                size={16}
                color={
                  activeTab === 'import' ? colors.primaryLight : colors.textMuted
                }
              />
              <Text
                style={[
                  styles.tabBtnText,
                  activeTab === 'import' && styles.tabBtnTextActive,
                ]}
              >
                Restaurar Dados
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.contentScroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* CARTÃO GOOGLE DRIVE (EM AMBAS AS ABAS) */}
            <View style={styles.gdriveCard}>
              <View style={styles.gdriveHeader}>
                <View style={styles.gdriveTitleRow}>
                  <View style={styles.gdriveIconBox}>
                    <Ionicons name="logo-google" size={18} color="#4285F4" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.gdriveTitle}>Google Drive</Text>
                    <Text style={styles.gdriveSubtitle}>
                      Pasta: &quot;{GDRIVE_CONFIG.FOLDER_NAME}&quot;
                    </Text>
                  </View>
                </View>

                <View style={styles.tokenToggleBtn}>
                  <Ionicons
                    name={isCloudConnected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={14}
                    color={isCloudConnected ? colors.income : colors.textMuted}
                  />
                  <Text
                    style={[styles.tokenToggleText, isCloudConnected && { color: colors.income }]}
                  >
                    {isCloudConnected ? 'Conectado' : 'Desconectado'}
                  </Text>
                </View>
              </View>

              {/* Informações de último backup */}
              <View style={styles.gdriveMetaBox}>
                <View style={styles.gdriveMetaItem}>
                  <Text style={styles.gdriveMetaLabel}>Último Backup em Nuvem:</Text>
                  <Text style={styles.gdriveMetaValue}>
                    {cloudMeta?.lastBackupDate
                      ? formatDateBR(cloudMeta.lastBackupDate)
                      : 'Nenhum backup em nuvem ainda'}
                  </Text>
                </View>
                <View style={styles.gdriveMetaItem}>
                  <Text style={styles.gdriveMetaLabel}>Tamanho:</Text>
                  <Text style={styles.gdriveMetaValue}>
                    {formatBytes(cloudMeta?.lastBackupSizeBytes)}
                  </Text>
                </View>
              </View>

              {/* Conta Google: login nativo (escopo restrito drive.file) */}
              <View style={styles.tokenBox}>
                {isCloudConnected ? (
                  <View style={styles.tokenActionsRow}>
                    <Text style={[styles.tokenHelp, { flex: 1 }]} numberOfLines={1}>
                      Conta: {cloudMeta?.connectedEmail}
                    </Text>
                    <TouchableOpacity
                      style={styles.tokenDisconnectBtn}
                      onPress={() => void handleDisconnectGoogle()}
                      accessibilityRole="button"
                    >
                      <Text style={styles.tokenDisconnectText}>Desconectar</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <>
                    <Text style={styles.tokenHelp}>{NOT_CONNECTED_MESSAGE}</Text>
                    <TouchableOpacity
                      style={styles.tokenSaveBtn}
                      onPress={() => void handleConnectGoogle()}
                      disabled={isConnecting}
                      accessibilityRole="button"
                    >
                      {isConnecting ? (
                        <ActivityIndicator color={colors.onAccent} size="small" />
                      ) : (
                        <Text style={styles.tokenSaveBtnText}>Entrar com Google</Text>
                      )}
                    </TouchableOpacity>
                  </>
                )}
              </View>

              {/* Ação Principal do Google Drive correspondente à aba ativa */}
              {activeTab === 'export' ? (
                <TouchableOpacity
                  style={[
                    styles.gdriveActionButton,
                    { backgroundColor: colors.googleBlue },
                    !isCloudConnected && { opacity: 0.4 },
                  ]}
                  onPress={handleUploadCloudBackup}
                  disabled={isCloudLoading || !isCloudConnected}
                  accessibilityState={{ disabled: isCloudLoading || !isCloudConnected }}
                >
                  {isCloudLoading ? (
                    <ActivityIndicator color={colors.onAccent} size="small" />
                  ) : (
                    <Ionicons name="cloud-upload" size={18} color={colors.onAccent} />
                  )}
                  <Text style={styles.actionButtonText}>
                    {isCloudLoading
                      ? 'Enviando para o Google Drive...'
                      : 'Fazer Backup na Nuvem (Drive)'}
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[
                    styles.gdriveActionButton,
                    { backgroundColor: colors.income },
                    !isCloudConnected && { opacity: 0.4 },
                  ]}
                  onPress={handleRestoreCloudBackup}
                  disabled={isCloudLoading || !isCloudConnected}
                  accessibilityState={{ disabled: isCloudLoading || !isCloudConnected }}
                >
                  {isCloudLoading ? (
                    <ActivityIndicator color={colors.onAccent} size="small" />
                  ) : (
                    <Ionicons name="cloud-download" size={18} color={colors.onAccent} />
                  )}
                  <Text style={styles.actionButtonText}>
                    {isCloudLoading
                      ? 'Baixando do Google Drive...'
                      : 'Restaurar da Nuvem (Drive)'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {activeTab === 'import' ? <PreUpdateCopyCard onRestored={onClose} /> : null}

            {/* DIVISOR DE MÉTODOS */}
            <View style={styles.sectionDividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerLabel}>OU ARQUIVO LOCAL (.JSON)</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* CONTEÚDO LOCAL DA ABA ATIVA */}
            {activeTab === 'export' ? (
              <View>
                <Text style={styles.sectionDesc}>
                  Exporte todas as suas {categories.length} categorias, {transactions.length}{' '}
                  lançamentos, contas, faturas e configurações em arquivo .json seguro.
                </Text>

                <TouchableOpacity
                  style={styles.actionButton}
                  onPress={handleExportAndShareFile}
                  disabled={isExporting}
                >
                  {isExporting ? (
                    <ActivityIndicator color={colors.onAccent} size="small" />
                  ) : (
                    <Ionicons name="share-outline" size={18} color={colors.onAccent} />
                  )}
                  <Text style={styles.actionButtonText}>
                    {isExporting
                      ? 'Gerando Arquivo...'
                      : 'Salvar arquivo (.json)'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={handleGenerateBackup}
                  disabled={isExporting}
                >
                  <Ionicons
                    name="refresh"
                    size={16}
                    color={colors.primaryLight}
                  />
                  <Text style={styles.secondaryButtonText}>
                    Gerar Prévia JSON Atualizada
                  </Text>
                </TouchableOpacity>

                {exportedJson ? (
                  <View style={styles.jsonBox}>
                    <View style={styles.jsonHeader}>
                      <Text style={styles.jsonLabel}>Prévia do JSON:</Text>
                      <TouchableOpacity
                        style={styles.copyBtn}
                        onPress={handleCopy}
                      >
                        <Ionicons
                          name={isCopied ? 'checkmark' : 'copy-outline'}
                          size={14}
                          color={isCopied ? colors.income : colors.primaryLight}
                        />
                        <Text style={styles.copyBtnText}>
                          {isCopied ? 'Pronto!' : 'Copiar'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <TextInput
                      style={styles.jsonInput}
                      value={previewJson}
                      multiline
                      editable={false}
                      selectTextOnFocus
                    />
                  </View>
                ) : null}
              </View>
            ) : (
              <View>
                <Text style={styles.sectionDesc}>
                  Selecione o arquivo `.json` no seu dispositivo (recomendado) ou
                  cole o texto do backup abaixo para restaurar os dados.
                </Text>

                <TouchableOpacity
                  style={styles.actionButton}
                  onPress={handlePickJsonFile}
                  disabled={isPickingFile || isRestoring}
                >
                  {isPickingFile ? (
                    <ActivityIndicator color={colors.onAccent} size="small" />
                  ) : (
                    <Ionicons
                      name="document-attach-outline"
                      size={18}
                      color={colors.onAccent}
                    />
                  )}
                  <Text style={styles.actionButtonText}>
                    {isPickingFile
                      ? 'Lendo Arquivo...'
                      : 'Selecionar Arquivo (.json)'}
                  </Text>
                </TouchableOpacity>

                {pickedFile ? (
                  <View style={styles.pickedFileCard}>
                    <View style={styles.pickedFileInfo}>
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={colors.income}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pickedFileName} numberOfLines={1}>
                          {pickedFile.name}
                        </Text>
                        <Text style={styles.pickedFileMeta}>
                          {pickedFile.categoriesCount} categorias ·{' '}
                          {pickedFile.transactionsCount} transações
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={() => setPickedFile(null)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons
                        name="close-circle"
                        size={20}
                        color={colors.textMuted}
                      />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TextInput
                    style={styles.importInput}
                    placeholder="Ou cole aqui o texto de um backup JSON..."
                    placeholderTextColor={colors.textMuted}
                    value={importJsonText}
                    onChangeText={setImportJsonText}
                    multiline
                    numberOfLines={6}
                  />
                )}

                <TouchableOpacity
                  style={[
                    styles.actionButton,
                    { backgroundColor: colors.income, marginBottom: 4 },
                  ]}
                  onPress={handleRestore}
                  disabled={isRestoring || isPickingFile}
                >
                  {isRestoring ? (
                    <ActivityIndicator color={colors.onAccent} size="small" />
                  ) : (
                    <Ionicons name="cloud-upload" size={18} color={colors.onAccent} />
                  )}
                  <Text style={styles.actionButtonText}>
                    {isRestoring ? 'Restaurando Dados...' : 'Restaurar Dados Locais'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
            <View style={{ height: 30 }} />
          </ScrollView>
        </View>
      </View>
      <ConfirmActionModal
        visible={pendingRestore !== null}
        icon="cloud-download-outline"
        title={pendingRestore === 'cloud' ? 'Restaurar do Google Drive' : 'Confirmar restauração'}
        description={
          pendingRestore === 'cloud'
            ? `Baixar e restaurar o backup mais recente da pasta "${GDRIVE_CONFIG.FOLDER_NAME}"?`
            : pickedFile
            ? `Restaurar ${pickedFile.categoriesCount} categorias e ${pickedFile.transactionsCount} lançamentos do arquivo "${pickedFile.name}"?`
            : 'Restaurar o conteúdo do backup colado?'
        }
        accountingEffect="Todos os dados atuais deste aparelho são substituídos pelos do backup. Não dá para desfazer."
        confirmLabel="Restaurar"
        isLoading={isRestoring || isCloudLoading}
        onClose={() => setPendingRestore(null)}
        onConfirm={pendingRestore === 'cloud' ? runCloudRestore : runLocalRestore}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: '88%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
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
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceElevated,
    marginHorizontal: 20,
    marginTop: 14,
    borderRadius: 12,
    padding: 4,
    gap: 6,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  tabBtnActive: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabBtnText: {
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: '600',
  },
  tabBtnTextActive: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  contentScroll: {
    padding: 20,
  },
  gdriveCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: withAlpha(colors.info, 0.3),
    padding: 16,
    marginBottom: 16,
  },
  gdriveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  gdriveTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  gdriveIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: withAlpha(colors.info, 0.15),
    alignItems: 'center',
    justifyContent: 'center',
  },
  gdriveTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  gdriveSubtitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 1,
  },
  tokenToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tokenToggleText: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '600',
  },
  gdriveMetaBox: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 10,
    gap: 6,
    marginBottom: 12,
  },
  gdriveMetaItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  gdriveMetaLabel: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  gdriveMetaValue: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  tokenBox: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tokenHelp: {
    fontSize: 11,
    color: colors.textSecondary,
    marginBottom: 8,
    lineHeight: 16,
  },
  tokenInput: {
    backgroundColor: colors.background,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 8,
    fontSize: 12,
    color: colors.textPrimary,
    fontFamily: 'monospace',
    marginBottom: 8,
  },
  tokenActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  tokenSaveBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  tokenSaveBtnText: {
    color: colors.onAccent,
    fontSize: 11,
    fontWeight: '700',
  },
  tokenDisconnectBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  tokenDisconnectText: {
    color: colors.accentRed,
    fontSize: 11,
    fontWeight: '600',
  },
  gdriveActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  sectionDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 12,
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.5,
  },
  sectionDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
    marginBottom: 14,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
    marginBottom: 12,
  },
  actionButtonText: {
    color: colors.onAccent,
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 6,
    marginBottom: 14,
  },
  secondaryButtonText: {
    color: colors.primaryLight,
    fontSize: 13,
    fontWeight: '600',
  },
  pickedFileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.income,
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    gap: 10,
  },
  pickedFileInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pickedFileName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  pickedFileMeta: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  jsonBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  jsonHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  jsonLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  copyBtnText: {
    fontSize: 11,
    color: colors.primaryLight,
    fontWeight: '700',
  },
  jsonInput: {
    backgroundColor: colors.background,
    borderRadius: 10,
    padding: 10,
    fontSize: 11,
    fontFamily: 'monospace',
    color: colors.textSecondary,
    maxHeight: 160,
  },
  importInput: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
    fontSize: 12,
    fontFamily: 'monospace',
    color: colors.textPrimary,
    minHeight: 120,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
});
