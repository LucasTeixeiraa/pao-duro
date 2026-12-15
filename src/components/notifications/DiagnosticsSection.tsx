import React, { useCallback, useEffect, useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useDatabase } from '../../db/DatabaseContext';
import { NotificationDiagnosticsRepository } from '../../db/repositories';
import { DiagnosticEntry, toTestCase } from '../../domain/notifications/diagnostics';
import { INSTITUTION_LABELS } from '../../domain/notifications/institutions';
import { onInboxChanged } from '../../hooks/notificationInboxEvents';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { SettingsGroup, SettingsRow } from '../settings/SettingsRow';
import { Button, ConfirmActionModal } from '../ui';
import { formatOccurredAt } from './InboxItemRow';

const OUTCOME_LABELS: Record<string, string> = {
  fila: 'foi para a fila',
  ruido: 'descartada: não é movimentação',
  sem_valor: 'descartada: sem valor',
  sem_intencao: 'descartada: tipo não reconhecido',
  pacote_desconhecido: 'descartada: app fora da lista',
};

/**
 * Gravador de Diagnóstico: desligado por padrão. Guarda neste aparelho as
 * notificações lidas (com dígitos e nomes mascarados) e o que o parser fez, para
 * virar caso de teste de um banco novo.
 */
export const DiagnosticsSection: React.FC = () => {
  const { db } = useDatabase();
  const [enabled, setEnabled] = useState(false);
  const [log, setLog] = useState<DiagnosticEntry[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);

  const reload = useCallback(async () => {
    if (!db) return;
    setEnabled(await NotificationDiagnosticsRepository.isEnabled(db));
    setLog(await NotificationDiagnosticsRepository.list(db));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload])
  );
  useEffect(() => onInboxChanged(() => void reload()), [reload]);

  const toggle = async (value: boolean) => {
    if (!db) return;
    await NotificationDiagnosticsRepository.setEnabled(db, value);
    setEnabled(value);
  };

  const share = () =>
    Share.share({
      title: 'Casos de teste da captura',
      message: log.map(toTestCase).join('\n\n'),
    });

  const clear = async () => {
    if (!db) return;
    await NotificationDiagnosticsRepository.clear(db);
    setConfirmClear(false);
    await reload();
  };

  return (
    <SettingsGroup title="Gravador de Diagnóstico">
      <SettingsRow
        icon="bug-outline"
        color={colors.textSecondary}
        label="Gravar notificações lidas"
        description="Para criar o suporte a um banco novo. Fica só neste aparelho, com valores e nomes mascarados."
        switchValue={enabled}
        onSwitchChange={(v) => void toggle(v)}
        divider={log.length > 0}
      />
      {log.length > 0 ? (
        <View style={styles.body}>
          {log.slice(0, 5).map((entry) => (
            <Text key={`${entry.at}-${entry.packageName}-${entry.title}`} style={styles.entry} numberOfLines={2}>
              {entry.institution ? INSTITUTION_LABELS[entry.institution] : entry.packageName} ·{' '}
              {formatOccurredAt(entry.at)} · {OUTCOME_LABELS[entry.outcome] ?? entry.outcome}
            </Text>
          ))}
          <Text style={styles.caption}>{log.length} registro(s) guardado(s)</Text>
          <Button label="Compartilhar como casos de teste" icon="share-outline" variant="secondary" fullWidth onPress={share} />
          <Button label="Apagar registros" icon="trash-outline" variant="ghost" fullWidth onPress={() => setConfirmClear(true)} />
        </View>
      ) : null}
      <ConfirmActionModal
        visible={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={clear}
        title="Apagar os registros?"
        description="Os registros do Gravador de Diagnóstico saem deste aparelho. A fila e os lançamentos não mudam."
        confirmLabel="Apagar"
      />
    </SettingsGroup>
  );
};

const styles = StyleSheet.create({
  body: {
    gap: spacing[4],
    paddingVertical: spacing[6],
  },
  entry: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  caption: {
    ...typography.text.caption,
    color: colors.textMuted,
  },
});
