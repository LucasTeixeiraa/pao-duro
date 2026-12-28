import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { AppSettingsRepository, SETTING_KEYS } from '../db/repositories';
import { CloudBackupMetadata, formatBytes, GDRIVE_CONFIG, GoogleDriveService } from '../services/googleDriveService';
import { DriveBackupFile } from '../services/driveBackups';
import { describeGoogleAuthError, GoogleAuth } from '../services/googleAuth';
import { getTodayDateString } from '../utils/formatters';
import { isSaveAsAvailable, saveAs } from '../../modules/save-file';

export interface PickedBackupFile {
  name: string;
  content: string;
  categoriesCount: number;
  transactionsCount: number;
}

type Busy = 'export' | 'share' | 'pick' | 'connect' | 'upload' | 'restore' | null;
/** De onde vem a restauração que espera confirmação */
export type PendingRestore = { from: 'file'; file: PickedBackupFile } | { from: 'cloud'; token: string; file: DriveBackupFile };

const NOT_CONNECTED = 'Entre com sua conta Google para usar o backup no Drive.';
const messageOf = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

/** Backup e restauração, no Google Drive ou em arquivo. O backup é sempre gerado na hora. */
export function useBackupActions(visible: boolean, onRestored: () => void) {
  const { db } = useDatabase();
  const { exportBackupJSON, importBackupJSON } = useFinancial();
  const [busy, setBusy] = useState<Busy>(null);
  const [cloud, setCloud] = useState<CloudBackupMetadata | null>(null);
  const [pending, setPending] = useState<PendingRestore | null>(null);
  /** Mais de um backup na conta (um por celular): a pessoa escolhe qual restaurar */
  const [choices, setChoices] = useState<{ token: string; files: DriveBackupFile[] } | null>(null);

  const reloadCloud = useCallback(async () => {
    if (!db) return;
    setCloud(await GoogleDriveService.getCloudBackupMetadata(db));
  }, [db]);

  useEffect(() => {
    if (!visible || !db) return;
    let active = true;
    GoogleDriveService.getCloudBackupMetadata(db)
      .then((meta) => {
        if (active) setCloud(meta);
      })
      .catch((err) => console.warn('[backup] falha ao ler o estado do Drive:', err));
    return () => {
      active = false;
    };
  }, [visible, db]);

  /** Um passo por vez: mostra o andamento e transforma a falha em aviso. */
  const run = async (kind: Busy, failTitle: string, fallback: string, action: () => Promise<void>) => {
    setBusy(kind);
    try {
      await action();
    } catch (err) {
      Alert.alert(failTitle, messageOf(err, fallback));
    } finally {
      setBusy(null);
    }
  };

  /** Gera o backup na hora, num arquivo temporário do app */
  const writeBackup = async () => {
    const file = new File(Paths.cache, `backup-budgetcontrol-${getTodayDateString()}.json`);
    file.create({ overwrite: true });
    file.write(await exportBackupJSON());
    return file;
  };
  const markFileBackup = async () => {
    if (db) await AppSettingsRepository.set(db, SETTING_KEYS.lastFileBackupDate, new Date().toISOString());
  };

  const share = async (file: File) => {
    if (!(await Sharing.isAvailableAsync())) throw new Error('Este celular não permite compartilhar arquivos.');
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Compartilhar backup (.json)',
      UTI: 'public.json',
    });
    // O compartilhar não diz se a pessoa concluiu: vale a data em que o arquivo saiu do app
    await markFileBackup();
  };

  /** Tela "Salvar em" do Android; sem ela, o compartilhar */
  const saveFile = () =>
    run('export', 'Não foi possível salvar o arquivo', 'Tente novamente.', async () => {
      const file = await writeBackup();
      if (!isSaveAsAvailable()) {
        await share(file);
        return;
      }
      const savedName = await saveAs(file.uri, file.name, 'application/json');
      if (savedName === null) return;
      await markFileBackup();
      Alert.alert('Backup salvo', `O arquivo "${savedName}" está na pasta que você escolheu.`);
    });

  const shareFile = () =>
    run('share', 'Não foi possível compartilhar o arquivo', 'Tente novamente.', async () => share(await writeBackup()));

  const pickFile = () =>
    run('pick', 'Não foi possível ler o arquivo', 'Escolha um backup .json do Pão Duro.', async () => {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      const asset = result.canceled ? undefined : result.assets?.[0];
      if (!asset) return;
      const content = (
        await FileSystemLegacy.readAsStringAsync(asset.uri, { encoding: FileSystemLegacy.EncodingType.UTF8 })
      ).trim();
      let parsed: { categories?: unknown; transactions?: unknown } | null = null;
      try {
        parsed = JSON.parse(content);
      } catch {
        // Tratado logo abaixo: a mensagem do JSON.parse não ajuda ninguém
      }
      if (!parsed || !Array.isArray(parsed.categories) || !Array.isArray(parsed.transactions)) {
        throw new Error('Este arquivo não é um backup do Pão Duro.');
      }
      setPending({
        from: 'file',
        file: {
          name: asset.name || 'backup.json',
          content,
          categoriesCount: parsed.categories.length,
          transactionsCount: parsed.transactions.length,
        },
      });
    });

  const connect = () =>
    run('connect', 'Não foi possível conectar', 'Tente novamente.', async () => {
      try {
        if (await GoogleAuth.signIn()) await reloadCloud();
      } catch (err) {
        throw new Error(describeGoogleAuthError(err));
      }
    });

  const disconnect = () =>
    run('connect', 'Não foi possível desconectar', 'Tente novamente.', async () => {
      if (!db) return;
      await GoogleDriveService.disconnect(db);
      await reloadCloud();
    });

  const upload = () =>
    run('upload', 'O backup não foi salvo no Drive', 'Confira a internet e tente de novo.', async () => {
      if (!db) return;
      const token = await GoogleDriveService.getAccessToken(db);
      if (!token) throw new Error(NOT_CONNECTED);
      const res = await GoogleDriveService.uploadBackup(db, token, await exportBackupJSON());
      await reloadCloud();
      Alert.alert(
        'Backup salvo no Drive',
        `Está na pasta "${GDRIVE_CONFIG.FOLDER_NAME}" do seu Google Drive (${formatBytes(res.sizeBytes)}).`
      );
    });

  const askCloudRestore = () =>
    run('restore', 'Não foi possível abrir o Drive', 'Confira a internet e tente de novo.', async () => {
      if (!db) return;
      const token = await GoogleDriveService.getAccessToken(db);
      if (!token) throw new Error(NOT_CONNECTED);
      const files = await GoogleDriveService.listBackups(token);
      if (files.length === 0) throw new Error(`Nenhum backup na pasta "${GDRIVE_CONFIG.FOLDER_NAME}" desta conta.`);
      if (files.length > 1) setChoices({ token, files });
      else setPending({ from: 'cloud', token, file: files[0] });
    });

  const confirmRestore = () =>
    run('restore', 'O backup não foi restaurado', 'Seus dados atuais continuam como estavam.', async () => {
      if (!db || !pending) return;
      try {
        const json =
          pending.from === 'file'
            ? pending.file.content
            : await GoogleDriveService.downloadBackup(pending.token, pending.file);
        const res = await importBackupJSON(json);
        if (!res.success) throw new Error(res.error || 'O arquivo não é um backup válido.');
      } finally {
        setPending(null);
      }
      Alert.alert('Backup restaurado', 'Os dados deste aparelho agora são os do backup.');
      onRestored();
    });

  return {
    busy,
    cloud,
    isConnected: Boolean(cloud?.connectedEmail),
    pending,
    cancelRestore: () => setPending(null),
    saveFile,
    shareFile,
    pickFile,
    connect,
    disconnect,
    upload,
    askCloudRestore,
    choices,
    cancelChoice: () => setChoices(null),
    chooseBackup: (file: DriveBackupFile) => {
      if (choices) setPending({ from: 'cloud', token: choices.token, file });
      setChoices(null);
    },
    confirmRestore,
  };
}
