import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { DEFAULT_PARTNER_NAME } from '../../db/coupleLink';
import { useDatabase } from '../../db/DatabaseContext';
import { AppSettingsRepository, SETTING_KEYS } from '../../db/repositories';
import { buildPixCode, parsePixKey, PixKeyType } from '../../domain/pix/brCode';
import { shareText } from '../../services/shareText';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { toCents } from '../../utils/currencyMath';
import { formatCurrency } from '../../utils/formatters';
import { QrCode } from '../QrCode';
import { Button, ModalSheet, MoneyText, TextField } from '../ui';

const TYPE_LABELS: Record<PixKeyType, string> = {
  cpf: 'CPF',
  cnpj: 'CNPJ',
  phone: 'Celular',
  email: 'E-mail',
  random: 'Chave aleatória',
};

interface PixSheetProps {
  visible: boolean;
  onClose: () => void;
  /** `receive`: a outra pessoa me paga (minha chave); `pay`: eu pago (chave dela) */
  direction: 'receive' | 'pay';
  amount: number;
  partnerName: string;
  isPrivacyMode: boolean;
}

/** Pix do acerto: QR Code para cobrar ou código para colar no app do banco. O app não movimenta dinheiro. */
export const PixSheet: React.FC<PixSheetProps> = ({ visible, onClose, direction, amount, partnerName, isPrivacyMode }) => {
  const { db } = useDatabase();
  const { userProfile } = useFinancial();
  const receive = direction === 'receive';
  const named = partnerName !== DEFAULT_PARTNER_NAME;
  const settingKey = receive ? SETTING_KEYS.pixKey : SETTING_KEYS.partnerPixKey;
  const [key, setKey] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!db || !visible) return;
    let alive = true;
    AppSettingsRepository.get(db, settingKey)
      .then((value) => {
        if (alive) setKey(value);
      })
      .catch((err) => console.warn('[Pix] falha ao ler a chave', err));
    return () => {
      alive = false;
    };
  }, [db, visible, settingKey]);

  const parsedDraft = parsePixKey(draft);
  const close = () => {
    setEditing(false);
    setCopied(false);
    onClose();
  };
  const saveKey = async () => {
    if (!db || !parsedDraft) return;
    await AppSettingsRepository.set(db, settingKey, parsedDraft.key);
    // A minha chave vai para o outro celular na próxima sincronização
    if (receive) await AppSettingsRepository.set(db, 'pending_couple_sync', '1');
    setKey(parsedDraft.key);
    setEditing(false);
    setCopied(false);
  };

  const askKey = editing || !key;
  const code = key
    ? buildPixCode({
        key,
        // Sem nome de verdade, o código leva "RECEBEDOR"; o banco mostra o titular da chave
        name: receive ? (userProfile.name === 'Você' ? '' : userProfile.name) : named ? partnerName : '',
        amountCents: toCents(amount),
        description: 'Acerto Pao Duro',
      })
    : '';
  const copy = async () => {
    await Clipboard.setStringAsync(code);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={close}
      onBack={editing && key ? () => setEditing(false) : undefined}
      title={receive ? 'Cobrar com Pix' : 'Pagar com Pix'}
    >
      {askKey ? (
        <View style={styles.content}>
          <TextField
            label={receive ? 'Sua chave Pix' : `Chave Pix de ${partnerName}`}
            hint={
              parsedDraft
                ? `Tipo: ${TYPE_LABELS[parsedDraft.type]}`
                : draft.trim()
                  ? 'Confira a chave: não parece completa.'
                  : 'CPF, CNPJ, celular, e-mail ou chave aleatória'
            }
            value={draft}
            onChangeText={setDraft}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            maxLength={80}
          />
          <Text style={styles.caption}>
            {receive
              ? `Fica neste aparelho e vai cifrada para o de ${partnerName}, para facilitar os próximos acertos.`
              : 'Fica só neste aparelho.'}
          </Text>
          <Button label="Salvar chave" icon="checkmark" size="lg" fullWidth disabled={!parsedDraft} onPress={saveKey} />
        </View>
      ) : (
        <View style={styles.content}>
          {receive ? <QrCode value={code} label="QR Code do Pix" /> : null}
          <MoneyText value={amount} privacy={isPrivacyMode} variant="title" color={colors.textPrimary} style={styles.center} />
          <Text style={[styles.caption, styles.center]}>
            {receive
              ? `${named ? partnerName : 'A outra pessoa'} aponta a câmera do app do banco para o código. O valor já vai preenchido.`
              : 'Copie o código e cole no app do seu banco, em Pix › Copia e Cola. Confira o nome antes de pagar.'}
          </Text>
          <Button
            label={copied ? 'Código copiado' : 'Copiar código Pix'}
            icon={copied ? 'checkmark' : 'copy-outline'}
            size="lg"
            fullWidth
            onPress={copy}
          />
          {receive ? (
            <Button
              label="Enviar por mensagem"
              icon="share-outline"
              variant="secondary"
              fullWidth
              onPress={() => shareText(`Pix do nosso acerto, ${formatCurrency(amount)}:\n\n${code}`)}
            />
          ) : null}
          <Button
            label="Mudar a chave"
            icon="pencil"
            variant="ghost"
            fullWidth
            onPress={() => {
              setDraft(key ?? '');
              setEditing(true);
            }}
          />
          <Text style={[styles.caption, styles.center]}>Depois do Pix, volte e confirme o acerto.</Text>
        </View>
      )}
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  content: { gap: spacing[6], paddingBottom: spacing[6] },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  center: { textAlign: 'center' },
});
