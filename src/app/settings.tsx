import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { BackupModal } from '../components/settings/BackupModal';
import { CoupleSyncPairingModal } from '../components/couple/CoupleSyncPairingModal';
import { FixedExpensesModal } from '../components/FixedExpensesModal';
import { PaymentMethodsModal } from '../components/PaymentMethodsModal';
import { ScreenContainer } from '../components/ScreenContainer';
import { ProfileSheet } from '../components/settings/ProfileSheet';
import { MonthCloseSettings } from '../components/settings/MonthCloseSettings';
import { ReminderSettings } from '../components/settings/ReminderSettings';
import { SettingsGroup, SettingsRow } from '../components/settings/SettingsRow';
import { toggleAppLock } from '../components/security/AppLockGate';
import {
  AppLogo,
  Card,
  ConfirmActionModal,
  InfoHelpButton,
  InfoHelpPresets,
  ScreenHeader,
} from '../components/ui';
import { errorMessage } from '../components/wallet/sheetStyles';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { SETTING_KEYS } from '../db/repositories';
import { useBooleanSetting } from '../hooks/useBooleanSetting';
import { useSheet } from '../hooks/useSheet';
import { CoupleSyncMetadata, CoupleSyncService } from '../services/coupleSyncService';
import {
  CloudBackupMetadata,
  formatBytes,
  GDRIVE_CONFIG,
  GoogleDriveService,
} from '../services/googleDriveService';
import { colors } from '../theme/colors';
import { layout, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { formatDateBR } from '../utils/formatters';

type OpenModal = 'fixed' | 'payment' | 'backup' | 'pairing' | null;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function SettingsScreen() {
  const router = useRouter();
  const { db } = useDatabase();
  const {
    categories,
    paymentMethods,
    fixedExpenses,
    isPrivacyMode,
    togglePrivacyMode,
    resetToDefaults,
    userProfile,
    refreshSharedAccountStatus,
  } = useFinancial();

  const [modal, setModal] = useState<OpenModal>(null);
  const profileSheet = useSheet();
  const [cloudMeta, setCloudMeta] = useState<CloudBackupMetadata | null>(null);
  const [syncMeta, setSyncMeta] = useState<CoupleSyncMetadata | null>(null);
  const [resetVisible, setResetVisible] = useState(false);
  const [autoOpenKeyboard, setAutoOpenKeyboard] = useBooleanSetting(
    SETTING_KEYS.autoOpenAmountKeyboard,
    true
  );
  const [discountInvoices, setDiscountInvoices] = useBooleanSetting(
    SETTING_KEYS.discountInvoicesFromBalance,
    false
  );
  const [appLock, setAppLockStored] = useBooleanSetting(SETTING_KEYS.appLockEnabled, false);
  const [isResetting, setIsResetting] = useState(false);

  // Estado do backup e do pareamento (relido ao fechar as folhas que mexem neles).
  // Request-ID: uma leitura antiga que termina depois não sobrescreve a mais nova.
  const metadataRequest = useRef(0);
  const loadMetadata = useCallback((): Promise<void> => {
    if (!db) return Promise.resolve();
    const requestId = ++metadataRequest.current;
    return Promise.all([
      GoogleDriveService.getCloudBackupMetadata(db),
      CoupleSyncService.getSyncMetadata(db),
    ])
      .then(([cloud, sync]) => {
        if (requestId !== metadataRequest.current) return;
        setCloudMeta(cloud);
        setSyncMeta(sync);
      })
      .catch((err: unknown) => console.warn('[Ajustes] Falha ao ler o estado do backup/sync', err));
  }, [db]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  const closeModal = useCallback(() => {
    setModal(null);
    void loadMetadata();
    void refreshSharedAccountStatus();
  }, [loadMetadata, refreshSharedAccountStatus]);

  const confirmReset = async () => {
    setIsResetting(true);
    try {
      await resetToDefaults();
      setResetVisible(false);
    } catch (err) {
      Alert.alert('Não foi possível restaurar', errorMessage(err));
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <ScreenContainer paddingHorizontal={layout.screenPadding} contentContainerStyle={styles.content}>
      <ScreenHeader
        title="Ajustes"
        subtitle="Preferências, lembretes e dados"
        onBack={() => router.back()}
        style={styles.header}
      />

      <Card variant="default" onPress={() => profileSheet.open()} accessibilityLabel="Editar perfil">
        <View style={styles.profile}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(userProfile.name)}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.profileName} numberOfLines={1}>
              {userProfile.name}
            </Text>
            <Text style={styles.caption} numberOfLines={1}>
              {userProfile.email}
            </Text>
          </View>
          <Text style={styles.caption}>Editar</Text>
        </View>
      </Card>

      <SettingsGroup title="Organização">
        <SettingsRow
          icon="pricetags-outline"
          label="Categorias"
          description="Nomes, cores, tetos e conta padrão de cada categoria"
          badge={String(categories.length)}
          onPress={() => router.push('/categories')}
          divider
        />
        <SettingsRow
          icon="repeat-outline"
          color={colors.warning}
          label="Despesas fixas"
          description="Vencimentos, recorrência e prazos"
          badge={String(fixedExpenses.length)}
          onPress={() => setModal('fixed')}
          divider
        />
        <SettingsRow
          icon="wallet-outline"
          color={colors.secondary}
          label="Formas de pagamento"
          description="PIX, débito, crédito e a conta ligada a cada uma"
          badge={String(paymentMethods.length)}
          onPress={() => setModal('payment')}
        />
      </SettingsGroup>

      <SettingsGroup title="Ferramentas">
        <SettingsRow
          icon="download-outline"
          color={colors.vault}
          label="Importar extrato do banco"
          description="Arquivos OFX e CSV, sem duplicar lançamentos"
          onPress={() => router.push('/import')}
          divider
        />
        <SettingsRow
          icon="notifications-outline"
          color={colors.income}
          label="Notificações do banco"
          description="Avisos de compra, Pix e entrada viram lançamentos"
          onPress={() => router.push('/notification-inbox')}
          divider
        />
        <SettingsRow
          icon="calendar-outline"
          color={colors.secondary}
          label="Calendário de contas"
          description="Vencimentos e previsão do mês"
          onPress={() => router.push('/calendar')}
          divider
        />
        <SettingsRow
          icon="trophy-outline"
          color={colors.brand}
          label="Conquistas"
          description="Sequência de dias e medalhas"
          onPress={() => router.push('/achievements')}
        />
      </SettingsGroup>

      <MonthCloseSettings />

      <ReminderSettings />

      <SettingsGroup title="Exibição">
        <SettingsRow
          icon="eye-off-outline"
          color={colors.brand}
          label="Ocultar valores"
          description="Esconde os valores em todas as telas"
          switchValue={isPrivacyMode}
          onSwitchChange={() => void togglePrivacyMode()}
          divider
        />
        <SettingsRow
          icon="finger-print"
          color={colors.primary}
          label="Bloquear com digital"
          description="Pede a digital ou o PIN do celular ao abrir o app"
          switchValue={appLock}
          onSwitchChange={(next) => void toggleAppLock(next, setAppLockStored)}
          divider
        />
        <SettingsRow
          icon="keypad-outline"
          color={colors.secondary}
          label="Abrir teclado ao lançar"
          description="Ao entrar em Lançar, o teclado numérico do valor já abre"
          switchValue={autoOpenKeyboard}
          onSwitchChange={setAutoOpenKeyboard}
          divider
        />
        <SettingsRow
          icon="card-outline"
          color={colors.warning}
          label="Descontar faturas do saldo"
          description="O saldo do Início já mostra quanto sobra depois de pagar as faturas dos cartões"
          switchValue={discountInvoices}
          onSwitchChange={setDiscountInvoices}
        />
      </SettingsGroup>

      <SettingsGroup
        title="Backup e sincronização"
        right={<InfoHelpButton {...InfoHelpPresets.googleDriveBackup} />}
      >
        <SettingsRow
          icon="cloud-upload-outline"
          color={colors.info}
          label="Backup no Google Drive"
          description={
            cloudMeta?.lastBackupDate
              ? `Último: ${formatDateBR(cloudMeta.lastBackupDate)} · ${formatBytes(cloudMeta.lastBackupSizeBytes)}`
              : `Pasta "${GDRIVE_CONFIG.FOLDER_NAME}"`
          }
          badge={cloudMeta?.connectedEmail ? 'Conectado' : 'Conectar'}
          badgeColor={cloudMeta?.connectedEmail ? colors.income : colors.textSecondary}
          onPress={() => setModal('backup')}
          divider
        />
        <SettingsRow
          icon="people-outline"
          color={colors.couple}
          label="Conta compartilhada"
          description={
            syncMeta?.isPaired
              ? `Pareado com ${syncMeta.partnerName || 'parceiro(a)'} · criptografia de ponta a ponta`
              : 'Pareie dois aparelhos por QR Code para dividir despesas'
          }
          badge={syncMeta?.isPaired ? 'Pareado' : 'Parear'}
          badgeColor={syncMeta?.isPaired ? colors.income : colors.textSecondary}
          onPress={() => setModal('pairing')}
          divider
        />
        <SettingsRow
          icon="document-text-outline"
          label="Arquivo local (.json)"
          description="Salvar ou carregar um arquivo de backup"
          onPress={() => setModal('backup')}
        />
      </SettingsGroup>

      <SettingsGroup title="Zona de risco">
        <SettingsRow
          icon="refresh-outline"
          label="Restaurar dados iniciais"
          description="Apaga tudo deste aparelho e recria os dados de exemplo"
          danger
          onPress={() => setResetVisible(true)}
        />
      </SettingsGroup>

      <View style={styles.about}>
        <AppLogo size={28} />
        <Text style={styles.caption}>
          Pão Duro · versão {Constants.expoConfig?.version ?? '—'} · dados guardados só neste aparelho
        </Text>
      </View>

      <ProfileSheet
        key={`profile-${profileSheet.sheetKey}`}
        visible={profileSheet.visible}
        onClose={profileSheet.close}
      />
      <FixedExpensesModal visible={modal === 'fixed'} onClose={closeModal} />
      <PaymentMethodsModal visible={modal === 'payment'} onClose={closeModal} />
      <BackupModal visible={modal === 'backup'} onClose={closeModal} />
      <CoupleSyncPairingModal
        visible={modal === 'pairing'}
        onClose={closeModal}
        onPairingComplete={() => {
          void loadMetadata();
          void refreshSharedAccountStatus();
        }}
      />

      <ConfirmActionModal
        visible={resetVisible}
        variant="danger"
        title="Restaurar dados iniciais"
        description="Apagar todos os dados deste aparelho e voltar ao estado inicial? Não dá para desfazer."
        accountingEffect="São apagados lançamentos, contas, caixinhas, cartões, faturas, categorias, formas de pagamento e acertos. O pareamento e os backups no Drive continuam como estão."
        confirmLabel="Apagar e restaurar"
        cancelLabel="Cancelar"
        isLoading={isResetting}
        onClose={() => setResetVisible(false)}
        onConfirm={confirmReset}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 0,
    gap: layout.sectionGap,
  },
  header: {
    paddingHorizontal: 0,
  },
  flex: {
    flex: 1,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandSoft,
  },
  avatarText: {
    ...typography.text.cardTitle,
    color: colors.brandLight,
  },
  profileName: {
    ...typography.text.sectionTitle,
    color: colors.textPrimary,
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  about: {
    alignItems: 'center',
    gap: spacing[4],
    paddingVertical: spacing[6],
  },
});
