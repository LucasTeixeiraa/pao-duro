import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { isWeb } from '../../constants/platform';
import { useFinancial } from '../../context/FinancialContext';
import { useBackupActions } from '../../hooks/useBackupActions';
import { backupOwner } from '../../services/driveBackups';
import { formatBytes, GDRIVE_CONFIG } from '../../services/googleDriveService';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatDateBR } from '../../utils/formatters';
import { Button, Card, ConfirmActionModal, InfoHelpButton, InfoHelpPresets, ModalSheet, SegmentedControl } from '../ui';
import { OptionPickerContent } from '../OptionPickerModal';
import { PreUpdateCopyCard } from './PreUpdateCopyCard';

type BackupTab = 'export' | 'import';

interface BackupModalProps {
  visible: boolean;
  onClose: () => void;
  initialTab?: BackupTab;
}

const TABS = [
  { key: 'export', label: 'Fazer backup', icon: 'cloud-upload-outline' },
  { key: 'import', label: 'Restaurar', icon: 'cloud-download-outline' },
] as const;

/** Ajustes › Backup e restauração: Google Drive e arquivo, lado a lado, em cada aba. */
export const BackupModal: React.FC<BackupModalProps> = ({ visible, onClose, initialTab = 'export' }) => {
  const { categories, transactions } = useFinancial();
  const [tab, setTab] = useState<BackupTab>(initialTab);
  const backup = useBackupActions(visible, onClose);
  const { busy, cloud, isConnected, pending } = backup;
  const isExport = tab === 'export';

  if (backup.choices) {
    return (
      <ModalSheet
        visible={visible}
        onClose={onClose}
        onBack={backup.cancelChoice}
        title="Qual backup restaurar?"
        subtitle="Há mais de um celular salvando nesta conta Google"
        scrollable={false}
        contentStyle={styles.picker}
      >
        <OptionPickerContent
          options={backup.choices.files.map((f) => ({
            value: f.id,
            label: backupOwner(f) ? `Backup de ${backupOwner(f)}` : f.name.replace(/\.json$/, ''),
            subtitle: [f.modifiedTime ? formatDateBR(f.modifiedTime) : null, formatBytes(Number(f.size))].filter(Boolean).join(' · '),
            icon: 'cloud-outline',
            iconFamily: 'ionicons',
            color: colors.googleBlue,
          }))}
          onSelect={(opt) => {
            const file = backup.choices?.files.find((f) => f.id === opt.value);
            if (file) backup.chooseBackup(file);
          }}
          searchable={false}
          hideSelectionIndicator
        />
      </ModalSheet>
    );
  }

  return (
    <>
      <ModalSheet visible={visible} onClose={onClose} title="Backup e restauração">
        <View style={styles.content}>
          <SegmentedControl options={TABS} value={tab} onChange={setTab} accessibilityLabel="Fazer backup ou restaurar" />

          {isWeb ? null : (
          <Card variant="default" style={styles.card}>
            <View style={styles.row}>
              <View style={[styles.icon, { backgroundColor: withAlpha(colors.googleBlue, 0.16) }]}>
                <Ionicons name="logo-google" size={layout.iconMd} color={colors.googleBlue} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.title}>Google Drive</Text>
                <Text style={styles.caption} numberOfLines={1}>
                  {isConnected ? cloud?.connectedEmail : 'Nenhuma conta conectada'}
                </Text>
              </View>
              <InfoHelpButton {...InfoHelpPresets.googleDriveBackup} />
            </View>
            {isConnected ? (
              <>
                <Text style={styles.text}>
                  {cloud?.lastBackupDate
                    ? `Último backup: ${formatDateBR(cloud.lastBackupDate)} (${formatBytes(cloud.lastBackupSizeBytes)})`
                    : 'Nenhum backup no Drive ainda.'}
                </Text>
                <Button
                  label={isExport ? 'Salvar no Google Drive' : 'Restaurar do Google Drive'}
                  icon={isExport ? 'cloud-upload-outline' : 'cloud-download-outline'}
                  fullWidth
                  loading={busy === 'upload' || (busy === 'restore' && !isExport && pending === null)}
                  disabled={busy !== null}
                  onPress={isExport ? backup.upload : backup.askCloudRestore}
                />
                <Button
                  label="Desconectar"
                  variant="ghost"
                  size="sm"
                  disabled={busy !== null}
                  onPress={backup.disconnect}
                />
              </>
            ) : (
              <>
                <Text style={styles.text}>
                  O app só enxerga os arquivos que ele mesmo cria, na pasta “{GDRIVE_CONFIG.FOLDER_NAME}”.
                </Text>
                <Button
                  label="Entrar com Google"
                  icon="logo-google"
                  fullWidth
                  loading={busy === 'connect'}
                  disabled={busy !== null}
                  onPress={backup.connect}
                />
              </>
            )}
          </Card>
          )}

          <Card variant="default" style={styles.card}>
            <View style={styles.row}>
              <View style={[styles.icon, { backgroundColor: withAlpha(colors.primary, 0.16) }]}>
                <Ionicons name="document-text-outline" size={layout.iconMd} color={colors.primary} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.title}>{isWeb ? 'Arquivo' : 'Arquivo no celular'}</Text>
                <Text style={styles.caption}>Formato .json, sem senha: guarde num lugar seu</Text>
              </View>
            </View>
            <Text style={styles.text}>
              {isExport
                ? `Leva ${transactions.length} lançamentos, ${categories.length} categorias, contas, fixas, cartões e ajustes.${
                    isWeb ? '' : ' As fotos dos comprovantes ficam no aparelho.'
                  }`
                : 'Escolha um backup salvo por este app, de qualquer versão. Antes de trocar os dados, ele pede confirmação.'}
            </Text>
            <Button
              label={!isExport ? 'Escolher arquivo' : isWeb ? 'Baixar arquivo' : 'Salvar arquivo'}
              icon={isExport ? 'save-outline' : 'folder-open-outline'}
              variant="secondary"
              fullWidth
              loading={busy === 'export' || busy === 'pick'}
              disabled={busy !== null}
              onPress={isExport ? backup.saveFile : backup.pickFile}
            />
            {isExport ? (
              <Button
                label="Compartilhar"
                icon="share-social-outline"
                variant="ghost"
                fullWidth
                loading={busy === 'share'}
                disabled={busy !== null}
                onPress={backup.shareFile}
              />
            ) : null}
          </Card>

          {isExport ? null : <PreUpdateCopyCard onRestored={onClose} />}
        </View>
      </ModalSheet>

      <ConfirmActionModal
        visible={pending !== null}
        variant="danger"
        icon="cloud-download-outline"
        title="Trocar os dados pelos do backup?"
        description={
          pending?.from === 'file'
            ? `"${pending.file.name}" tem ${pending.file.transactionsCount} lançamentos e ${pending.file.categoriesCount} categorias.`
            : pending
              ? `${backupOwner(pending.file) ? `Backup de ${backupOwner(pending.file)}` : 'Backup'} no Google Drive${
                  pending.file.modifiedTime ? `, salvo em ${formatDateBR(pending.file.modifiedTime)}` : ''
                }.`
              : ''
        }
        accountingEffect="Todos os dados atuais deste aparelho são substituídos. Não dá para desfazer."
        confirmLabel="Restaurar"
        isLoading={busy === 'restore'}
        onClose={backup.cancelRestore}
        onConfirm={backup.confirmRestore}
      />
    </>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  picker: { paddingHorizontal: spacing[8], paddingTop: spacing[6], paddingBottom: 0 },
  content: { gap: spacing[6], paddingBottom: spacing[6] },
  card: { gap: spacing[6] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[6] },
  icon: { width: 38, height: 38, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  text: { ...typography.text.body, color: colors.textSecondary },
});
