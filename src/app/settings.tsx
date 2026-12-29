import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { areWidgetsAvailable } from '../../modules/home-widgets';
import { BackupModal } from '../components/settings/BackupModal';
import { CoupleSettingsGroup } from '../components/settings/CoupleSettingsGroup';
import { FixedExpensesModal } from '../components/FixedExpensesModal';
import { PaymentMethodsSheet } from '../components/payment/PaymentMethodsSheet';
import { ScreenContainer } from '../components/ScreenContainer';
import { ProfileSheet } from '../components/settings/ProfileSheet';
import { MonthCloseSettings } from '../components/settings/MonthCloseSettings';
import { ReminderSettings } from '../components/settings/ReminderSettings';
import { WidgetsSheet } from '../components/settings/WidgetsSheet';
import { SettingsGroup, SettingsRow } from '../components/settings/SettingsRow';
import { toggleAppLock } from '../components/security/AppLockGate';
import { WebAppSettings } from '../components/web/WebAppSettings';
import {
  AppLogo,
  Card,
  ConfirmActionModal,
  InfoHelpButton,
  InfoHelpPresets,
  ScreenHeader,
} from '../components/ui';
import { errorMessage } from '../components/wallet/sheetStyles';
import { isWeb } from '../constants/platform';
import { WEB_VERSION } from '../constants/webVersion';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { SETTING_KEYS } from '../db/repositories';
import { useBooleanSetting } from '../hooks/useBooleanSetting';
import { useSheet } from '../hooks/useSheet';
import {
  CloudBackupMetadata,
  formatBytes,
  GoogleDriveService,
} from '../services/googleDriveService';
import { colors } from '../theme/colors';
import { layout, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { formatDateBR } from '../utils/formatters';

const MODALS = ['fixed', 'payment', 'backup', 'house', 'pairing', 'widgets'] as const;
type OpenModal = (typeof MODALS)[number] | null;

/** `/settings?open=backup` já abre a folha pedida (nuvem do cabeçalho, atalhos das Análises). */
const modalFromParam = (open?: string): OpenModal => MODALS.find((m) => m === open) ?? null;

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

  const { open } = useLocalSearchParams<{ open?: string }>();
  const [modal, setModal] = useState<OpenModal>(modalFromParam(open));
  // Com os Ajustes já abertos, um novo link troca a folha
  const [seenOpen, setSeenOpen] = useState(open);
  if (open !== seenOpen) {
    setSeenOpen(open);
    setModal(modalFromParam(open));
  }
  const profileSheet = useSheet();
  const [cloudMeta, setCloudMeta] = useState<CloudBackupMetadata | null>(null);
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

  // Estado do backup (relido ao fechar as folhas que mexem nele).
  // Request-ID: uma leitura antiga que termina depois não sobrescreve a mais nova.
  const metadataRequest = useRef(0);
  const loadMetadata = useCallback((): Promise<void> => {
    if (!db) return Promise.resolve();
    const requestId = ++metadataRequest.current;
    return GoogleDriveService.getCloudBackupMetadata(db)
      .then((cloud) => {
        if (requestId === metadataRequest.current) setCloudMeta(cloud);
      })
      .catch((err: unknown) => console.warn('[Ajustes] Falha ao ler o estado do backup', err));
  }, [db]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  const closeModal = useCallback(() => {
    setModal(null);
    void loadMetadata();
    // Restaurar um backup pode mudar a conexão do casal
    void refreshSharedAccountStatus();
  }, [loadMetadata, refreshSharedAccountStatus]);

  const confirmReset = async () => {
    setIsResetting(true);
    try {
      await resetToDefaults();
      setResetVisible(false);
      router.replace('/welcome');
    } catch (err) {
      Alert.alert('Não foi possível apagar', errorMessage(err));
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <ScreenContainer paddingHorizontal={layout.screenPadding} contentContainerStyle={styles.content}>
      <ScreenHeader
        title="Ajustes"
        onBack={() => router.back()}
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

      <SettingsGroup title="Seus lançamentos">
        <SettingsRow
          icon="pricetags-outline"
          label="Categorias"
          description="Nomes, cores, tetos e conta padrão de cada uma"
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
          description="Nome, ícone e de qual conta cada uma sai"
          badge={String(paymentMethods.length)}
          onPress={() => setModal('payment')}
          divider
        />
        {isWeb ? null : (
          <SettingsRow
            icon="notifications-outline"
            color={colors.income}
            label="Notificações do banco"
            description="Avisos de compra, Pix e entrada viram lançamentos"
            onPress={() => router.push('/notification-inbox')}
            divider
          />
        )}
        <SettingsRow
          icon="download-outline"
          color={colors.vault}
          label="Importar extrato"
          description="Arquivos OFX e CSV do banco, sem repetir lançamentos"
          onPress={() => router.push('/import')}
        />
      </SettingsGroup>

      <CoupleSettingsGroup sheet={modal === 'house' || modal === 'pairing' ? modal : null} onOpenSheet={setModal} />

      <MonthCloseSettings />

      {isWeb ? <WebAppSettings /> : <ReminderSettings />}

      <SettingsGroup title="Tela e privacidade">
        <SettingsRow
          icon="eye-off-outline"
          color={colors.brand}
          label="Ocultar valores"
          description="Esconde os valores em todas as telas"
          switchValue={isPrivacyMode}
          onSwitchChange={() => void togglePrivacyMode()}
          divider
        />
        {isWeb ? null : (
          <SettingsRow
            icon="finger-print"
            color={colors.primary}
            label="Bloquear com digital"
            description="Pede a digital ou o PIN do celular ao abrir o app"
            switchValue={appLock}
            onSwitchChange={(next) => void toggleAppLock(next, setAppLockStored)}
            divider
          />
        )}
        <SettingsRow
          icon="keypad-outline"
          color={colors.secondary}
          label="Abrir teclado ao lançar"
          description="Ao entrar em Lançar, o teclado do valor já abre"
          switchValue={autoOpenKeyboard}
          onSwitchChange={setAutoOpenKeyboard}
          divider
        />
        <SettingsRow
          icon="card-outline"
          color={colors.warning}
          label="Descontar faturas do saldo"
          description="O saldo do Início já mostra o que sobra depois das faturas"
          switchValue={discountInvoices}
          onSwitchChange={setDiscountInvoices}
          divider={areWidgetsAvailable}
        />
        {areWidgetsAvailable ? (
          <SettingsRow
            icon="apps-outline"
            color={colors.info}
            label="Widgets na tela inicial"
            description="Adicionar, trocar o fundo e personalizar"
            onPress={() => setModal('widgets')}
          />
        ) : null}
      </SettingsGroup>

      <SettingsGroup title="Seus dados" right={<InfoHelpButton {...InfoHelpPresets.googleDriveBackup} />}>
        <SettingsRow
          icon="cloud-upload-outline"
          color={colors.info}
          label="Backup e restauração"
          description={
            cloudMeta?.lastBackupDate
              ? `Drive: ${formatDateBR(cloudMeta.lastBackupDate)} · ${formatBytes(cloudMeta.lastBackupSizeBytes)}`
              : isWeb
                ? 'Num arquivo que você baixa'
                : 'No Google Drive ou num arquivo do celular'
          }
          badge={cloudMeta?.connectedEmail ? 'Drive ligado' : undefined}
          badgeColor={colors.income}
          onPress={() => setModal('backup')}
          divider
        />
        <SettingsRow
          icon="trash-outline"
          label="Apagar tudo e recomeçar"
          description="Volta às categorias iniciais, sem nenhum lançamento"
          danger
          onPress={() => setResetVisible(true)}
        />
      </SettingsGroup>

      <View style={styles.about}>
        <AppLogo size={28} />
        <Text style={styles.caption}>
          Pão Duro · versão {isWeb ? `web ${WEB_VERSION}` : (Constants.expoConfig?.version ?? '—')} · dados guardados só neste aparelho
        </Text>
      </View>

      <ProfileSheet
        key={`profile-${profileSheet.sheetKey}`}
        visible={profileSheet.visible}
        onClose={profileSheet.close}
      />
      <FixedExpensesModal visible={modal === 'fixed'} onClose={closeModal} />
      <PaymentMethodsSheet visible={modal === 'payment'} onClose={closeModal} />
      <BackupModal visible={modal === 'backup'} onClose={closeModal} />
      <WidgetsSheet visible={modal === 'widgets'} onClose={() => setModal(null)} />
      <ConfirmActionModal
        visible={resetVisible}
        variant="danger"
        title="Apagar tudo e recomeçar"
        description="Apagar todos os dados deste aparelho e voltar ao estado inicial? Não dá para desfazer."
        accountingEffect="São apagados lançamentos, contas, caixinhas, cartões, faturas, categorias, formas de pagamento e acertos. A conexão com a outra pessoa e os backups já feitos continuam como estão."
        confirmLabel="Apagar tudo"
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
