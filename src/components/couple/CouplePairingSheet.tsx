import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { isWeb } from '../../constants/platform';
import { useDatabase } from '../../db/DatabaseContext';
import { CoupleSyncMetadata, CoupleSyncService } from '../../services/coupleSyncService';
import { shareText } from '../../services/shareText';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatDateBR } from '../../utils/formatters';
import { QrCode } from '../QrCode';
import { Button, Card, ConfirmActionModal, FieldRow, ModalSheet, TextField } from '../ui';
import { errorMessage } from '../wallet/sheetStyles';
import { InviteScanner } from './InviteScanner';

type Step = 'start' | 'invite' | 'read';

const TITLES: Record<Step, string> = {
  start: 'Conectar com a outra pessoa',
  invite: 'Convite',
  read: 'Ler o convite',
};

interface CouplePairingSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Depois de ler um convite ou desconectar */
  onChanged?: () => void;
}

/**
 * Conexão entre os celulares do casal: um mostra o convite, o outro lê. O convite leva a
 * chave que cifra tudo o que os dois trocam; ela não passa por nenhum servidor.
 */
export const CouplePairingSheet: React.FC<CouplePairingSheetProps> = ({ visible, onClose, onChanged }) => {
  const { db } = useDatabase();
  const [step, setStep] = useState<Step>('start');
  const [meta, setMeta] = useState<CoupleSyncMetadata | null>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [unpairVisible, setUnpairVisible] = useState(false);

  const reload = useCallback(async () => {
    if (db) setMeta(await CoupleSyncService.getSyncMetadata(db));
  }, [db]);
  useEffect(() => {
    if (!visible || !db) return;
    let alive = true;
    CoupleSyncService.getSyncMetadata(db)
      .then((m) => {
        if (alive) setMeta(m);
      })
      .catch((err) => console.warn('[Casal] falha ao ler a conexão', err));
    return () => {
      alive = false;
    };
  }, [visible, db]);

  const close = () => {
    setStep('start');
    setCode('');
    onClose();
  };

  const run = async (failTitle: string, action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      Alert.alert(failTitle, errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const showInvite = () =>
    run('Não foi possível criar o convite', async () => {
      if (!db) return;
      setInvite(await CoupleSyncService.createInvite(db));
      setStep('invite');
      await reload();
      onChanged?.();
    });

  const accept = (text: string) =>
    run('Convite não aceito', async () => {
      if (!db) return;
      const name = await CoupleSyncService.acceptInvite(db, text);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onChanged?.();
      close();
      Alert.alert('Aparelhos conectados', `Agora sincronize em Planejar › A Dois para trocar os gastos com ${name}.`);
    });

  const unpair = () =>
    run('Não foi possível desconectar', async () => {
      if (!db) return;
      await CoupleSyncService.unpair(db);
      setUnpairVisible(false);
      setInvite(null);
      await reload();
      onChanged?.();
    });

  const paired = meta?.isPaired ?? false;
  // Quem convidou só sabe o nome do outro depois da primeira sincronização
  const partner = meta?.partnerName?.trim();

  return (
    <>
      <ModalSheet
        visible={visible}
        onClose={close}
        onBack={step === 'start' ? undefined : () => setStep('start')}
        title={TITLES[step]}
      >
        <View style={styles.content}>
          {step === 'start' ? (
            <>
              {paired ? (
                <Card variant="highlight" accent={colors.couple} padding="md">
                  <View style={styles.row}>
                    <Ionicons
                      name={partner ? 'checkmark-circle' : 'time-outline'}
                      size={layout.iconMd}
                      color={partner ? colors.income : colors.warning}
                    />
                    <View style={styles.flex}>
                      <Text style={styles.title}>
                        {partner ? `Conectado com ${partner}` : 'Convite criado'}
                      </Text>
                      <Text style={styles.caption}>
                        {partner
                          ? meta?.lastSyncDate
                            ? `Última sincronização: ${formatDateBR(meta.lastSyncDate)}`
                            : 'Ainda não sincronizaram'
                          : 'Falta o outro aparelho ler o convite e enviar as novidades dele'}
                      </Text>
                    </View>
                  </View>
                </Card>
              ) : (
                <Text style={styles.text}>
                  Um aparelho mostra o convite e o outro lê. Depois disso, os dois lançam gastos da casa e sincronizam. O
                  que é só seu continua só no seu aparelho.
                </Text>
              )}
              <Card variant="default" padding="none">
                <FieldRow
                  label={paired ? 'Neste aparelho' : 'Neste aparelho, para começar'}
                  value={paired ? 'Mostrar o convite de novo' : 'Criar convite'}
                  icon="qr-code-outline"
                  color={colors.couple}
                  onPress={busy ? undefined : () => void showInvite()}
                  divider={!paired}
                />
                {paired ? null : (
                  <FieldRow
                    label="O outro aparelho já criou"
                    value="Ler convite"
                    icon="scan-outline"
                    color={colors.couple}
                    onPress={() => setStep('read')}
                  />
                )}
              </Card>
              {paired ? (
                <Button
                  label="Desconectar"
                  icon="unlink-outline"
                  variant="ghostDanger"
                  fullWidth
                  onPress={() => setUnpairVisible(true)}
                />
              ) : null}
            </>
          ) : step === 'invite' && invite ? (
            <>
              <QrCode value={invite} label="QR Code do convite" />
              <Text style={styles.text}>
                No outro aparelho: Ajustes › Conexão entre vocês › Ler convite. Aponte a câmera para esta tela ou,
                na versão web, cole o convite.
              </Text>
              <Button
                label="Enviar convite por mensagem"
                icon="share-outline"
                variant="secondary"
                fullWidth
                onPress={() => void shareText(invite)}
              />
              <Text style={styles.caption}>
                Mande só para a outra pessoa: quem tem o convite consegue ler o que vocês trocam.
              </Text>
            </>
          ) : (
            <>
              <InviteScanner
                disabled={busy}
                onScanned={(text) => void accept(text)}
                onError={(message) => Alert.alert('Câmera indisponível', message)}
              />
              <TextField
                label={isWeb ? 'Cole o convite recebido' : 'Ou cole o convite recebido'}
                value={code}
                onChangeText={setCode}
                placeholder="Mensagem com o convite"
                multiline
              />
              <Button
                label="Conectar"
                icon="link-outline"
                variant="secondary"
                fullWidth
                loading={busy}
                disabled={!code.trim() || busy}
                onPress={() => void accept(code)}
              />
            </>
          )}
        </View>
      </ModalSheet>
      <ConfirmActionModal
        visible={unpairVisible}
        variant="danger"
        icon="unlink-outline"
        title="Desconectar os aparelhos?"
        description="Os dois param de trocar gastos. Para voltar, será preciso criar um convite novo."
        accountingEffect="Nenhum lançamento é apagado e nenhum saldo muda. A seção A Dois some até conectar de novo."
        confirmLabel="Desconectar"
        cancelLabel="Cancelar"
        isLoading={busy}
        onClose={() => setUnpairVisible(false)}
        onConfirm={() => void unpair()}
      />
    </>
  );
};

const styles = StyleSheet.create({
  content: { gap: spacing[8], paddingBottom: spacing[6] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[6] },
  flex: { flex: 1 },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  text: { ...typography.text.body, color: colors.textSecondary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
});
