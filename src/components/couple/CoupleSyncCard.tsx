import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { isWeb } from '../../constants/platform';
import { useFinancial } from '../../context/FinancialContext';
import { useCoupleSync } from '../../hooks/useCoupleSync';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button, Card } from '../ui';
import { CouplePairingSheet } from './CouplePairingSheet';

interface CoupleSyncCardProps {
  partnerName: string;
  onSynced?: () => void | Promise<void>;
}

/** Trocar novidades com a outra pessoa: pelo Drive ou por arquivo. */
export const CoupleSyncCard: React.FC<CoupleSyncCardProps> = ({ partnerName, onSynced }) => {
  const { refreshSharedAccountStatus } = useFinancial();
  const { busy, syncByDrive, sendFile, receiveFile } = useCoupleSync(partnerName, onSynced);
  const [pairingVisible, setPairingVisible] = useState(false);

  return (
    <Card variant="default" style={styles.card}>
      <View>
        <Text style={styles.title}>Sincronizar com {partnerName}</Text>
        <Text style={styles.caption}>
          {isWeb
            ? 'Um envia o arquivo e o outro recebe. Ele vai cifrado: só vocês dois conseguem ler.'
            : 'Pelo Google Drive, com a mesma conta nos dois celulares. Com contas diferentes, um envia o arquivo e o outro recebe.'}
        </Text>
      </View>
      {isWeb ? null : (
        <Button
          label="Sincronizar pelo Drive"
          icon="sync-outline"
          fullWidth
          loading={busy === 'drive'}
          disabled={busy !== null}
          onPress={() => void syncByDrive()}
        />
      )}
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            label="Enviar arquivo"
            variant="secondary"
            size="sm"
            icon="share-outline"
            fullWidth
            loading={busy === 'send'}
            disabled={busy !== null}
            onPress={() => void sendFile()}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label="Receber arquivo"
            variant="secondary"
            size="sm"
            icon="download-outline"
            fullWidth
            loading={busy === 'receive'}
            disabled={busy !== null}
            onPress={() => void receiveFile()}
          />
        </View>
      </View>
      <Button
        label="Conexão entre vocês"
        variant="ghost"
        size="sm"
        icon="qr-code-outline"
        onPress={() => setPairingVisible(true)}
      />
      <CouplePairingSheet
        visible={pairingVisible}
        onClose={() => {
          setPairingVisible(false);
          // Pode ter desconectado dentro da folha: a seção some se não houver mais vínculo
          void refreshSharedAccountStatus();
        }}
      />
    </Card>
  );
};

const styles = StyleSheet.create({
  card: { gap: spacing[6] },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  row: { flexDirection: 'row', gap: spacing[4] },
  flex: { flex: 1 },
});
