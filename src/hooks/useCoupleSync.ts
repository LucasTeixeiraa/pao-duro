import { useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { useFinancial } from '../context/FinancialContext';
import { getPartnerName } from '../db/coupleLink';
import { useDatabase } from '../db/DatabaseContext';
import { AppSettingsRepository } from '../db/repositories';
import { CoupleSyncResult, CoupleSyncService } from '../services/coupleSyncService';
import { GoogleDriveService } from '../services/googleDriveService';
import { capitalizeFirst } from '../utils/formatters';

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** O que mudou aqui depois de sincronizar, em frases para a pessoa. */
function describeResult(result: CoupleSyncResult, partnerName: string): string {
  const name = capitalizeFirst(partnerName);
  const lines = [
    result.mergedCount > 0
      ? `${result.mergedCount} ${plural(result.mergedCount, 'novidade', 'novidades')} de ${partnerName}.`
      : 'Tudo em dia: nada novo para receber.',
  ];
  const c = result.closures;
  if (c && c.inserted > 0) {
    lines.push(`${name} confirmou ${c.inserted === 1 ? 'um acerto' : `${c.inserted} acertos`}. Veja em Cálculo do ajuste.`);
  }
  if (c && c.reverted > 0) {
    lines.push(
      `${name} desfez ${c.reverted === 1 ? 'um acerto' : `${c.reverted} acertos`}; os gastos voltaram para o cálculo.` +
        (c.revertedWithTransfer > 0
          ? ' O lançamento que você tinha registrado do seu lado foi apagado e o saldo da conta voltou.'
          : '')
    );
  }
  if (c && c.divergences > 0) {
    lines.push('Há acertos em conflito entre os dois aparelhos. Confira em Cálculo do ajuste.');
  }
  if (result.conflicts > 0) {
    lines.push(
      `${name} mudou ou excluiu ${result.conflicts === 1 ? 'um gasto que já está' : `${result.conflicts} gastos que já estão`} num acerto confirmado aqui. Nada foi alterado: para aceitar, desfaça o acerto em Cálculo do ajuste e sincronize de novo.`
    );
  }
  return lines.join('\n\n');
}

type Busy = 'drive' | 'send' | 'receive' | null;

/**
 * Sincronizar com a outra pessoa: pelo Google Drive (os dois celulares na mesma conta
 * Google) ou trocando um arquivo cifrado por onde quiserem.
 */
export function useCoupleSync(partnerName: string, onSynced?: () => void | Promise<void>) {
  const router = useRouter();
  const { db } = useDatabase();
  const { reloadAllData, refreshSharedAccountStatus } = useFinancial();
  const [busy, setBusy] = useState<Busy>(null);

  const run = async (kind: Busy, action: () => Promise<CoupleSyncResult | null>) => {
    setBusy(kind);
    try {
      const result = await action();
      if (!result) return;
      await refreshSharedAccountStatus();
      await reloadAllData();
      await onSynced?.();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // O nome da outra pessoa pode ter chegado agora
      Alert.alert('Sincronizado', describeResult(result, db ? await getPartnerName(db) : partnerName));
    } catch (err) {
      Alert.alert('Não foi possível sincronizar', err instanceof Error ? err.message : 'Tente novamente.');
    } finally {
      setBusy(null);
    }
  };

  const syncByDrive = () =>
    run('drive', async () => {
      if (!db) return null;
      const token = await GoogleDriveService.getAccessToken(db);
      if (!token) {
        Alert.alert(
          'Conecte o Google Drive',
          `Entre com a mesma conta Google nos dois celulares. Se cada um usa a sua, toque em "Enviar arquivo" para mandar as novidades para ${partnerName}.`,
          [
            { text: 'Agora não', style: 'cancel' },
            { text: 'Conectar', onPress: () => router.push({ pathname: '/settings', params: { open: 'backup' } }) },
          ]
        );
        return null;
      }
      const folderId = await GoogleDriveService.ensureBackupFolder(token);
      return CoupleSyncService.syncNow(db, token, folderId);
    });

  const sendFile = () =>
    run('send', async () => {
      if (!db) return null;
      const content = await CoupleSyncService.exportForPartner(db);
      const file = new File(Paths.cache, 'pao-duro-novidades.enc');
      file.create({ overwrite: true });
      file.write(content);
      if (!(await Sharing.isAvailableAsync())) throw new Error('Este celular não permite compartilhar arquivos.');
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/octet-stream',
        dialogTitle: `Enviar novidades para ${partnerName}`,
      });
      await AppSettingsRepository.set(db, 'pending_couple_sync', '0');
      return null;
    });

  const receiveFile = () =>
    run('receive', async () => {
      if (!db) return null;
      const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      const asset = picked.canceled ? undefined : picked.assets?.[0];
      if (!asset) return null;
      const content = await FileSystemLegacy.readAsStringAsync(asset.uri, {
        encoding: FileSystemLegacy.EncodingType.UTF8,
      });
      return CoupleSyncService.importFromPartner(db, content);
    });

  return { busy, syncByDrive, sendFile, receiveFile };
}
