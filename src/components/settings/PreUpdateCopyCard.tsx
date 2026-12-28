import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { listPreUpdateCopies, restorePreUpdateCopy } from '../../db/database';
import { useDatabase } from '../../db/DatabaseContext';
import type { DatabaseCopy } from '../../db/preUpdateCopy';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatDateBR, getLocalDateISO } from '../../utils/formatters';
import { Button, Card, ConfirmActionModal } from '../ui';

/** Cópias que o app guardou sozinho antes de se atualizar, com a opção de voltar a uma delas. */
export const PreUpdateCopyCard: React.FC<{ onRestored: () => void }> = ({ onRestored }) => {
  const { db } = useDatabase();
  const { reloadAllData } = useFinancial();
  const [copies, setCopies] = useState<DatabaseCopy[]>([]);
  const [selected, setSelected] = useState<DatabaseCopy | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!db) return;
    let alive = true;
    listPreUpdateCopies(db)
      .then((list) => {
        if (alive) setCopies(list);
      })
      .catch((e: unknown) => console.warn('[backup] cópias não lidas:', e));
    return () => {
      alive = false;
    };
  }, [db]);

  if (copies.length === 0) return null;

  const restore = async () => {
    if (!db || !selected) return;
    setRestoring(true);
    setError(null);
    try {
      await restorePreUpdateCopy(db, selected);
      await reloadAllData();
      onRestored();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível voltar à cópia.');
    } finally {
      setRestoring(false);
      setSelected(null);
    }
  };

  return (
    <Card variant="default" style={styles.card}>
      <Text style={styles.title}>Cópias feitas antes de atualizar</Text>
      <Text style={styles.hint}>
        O app guarda uma cópia dos seus dados neste aparelho antes de cada atualização que muda o banco.
      </Text>
      {copies.map((copy) => (
        <View key={copy.name} style={styles.row}>
          <Text style={styles.date}>{formatDateBR(getLocalDateISO(new Date(copy.createdAt)))}</Text>
          <Button
            label="Voltar a esta cópia"
            variant="secondary"
            size="sm"
            onPress={() => setSelected(copy)}
            accessibilityLabel={`Voltar à cópia de ${formatDateBR(getLocalDateISO(new Date(copy.createdAt)))}`}
          />
        </View>
      ))}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <ConfirmActionModal
        visible={selected !== null}
        variant="danger"
        title="Voltar a esta cópia?"
        description="Os dados atuais deste aparelho são trocados pelos da cópia."
        accountingEffect="Tudo o que você lançou depois da cópia deixa de existir. O pareamento do casal continua."
        confirmLabel="Voltar à cópia"
        isLoading={restoring}
        onClose={() => setSelected(null)}
        onConfirm={restore}
      />
    </Card>
  );
};

const styles = StyleSheet.create({
  card: { gap: spacing[4], marginBottom: spacing[6] },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  hint: { ...typography.text.caption, color: colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  date: { ...typography.text.body, color: colors.textPrimary },
  error: { ...typography.text.caption, color: colors.expense },
});
