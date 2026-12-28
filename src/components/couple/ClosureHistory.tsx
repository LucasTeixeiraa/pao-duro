import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { Closure, formatClosurePeriod } from '../../domain/closures';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { capitalizeFirst, getTodayDateString } from '../../utils/formatters';
import { Badge, Button, Card, Chip, ConfirmActionModal, ModalSheet, MoneyText, SectionHeader } from '../ui';
import { errorMessage } from '../wallet/sheetStyles';

interface ClosureHistoryProps {
  closures: Closure[];
  /** Único lote que este aparelho pode desfazer agora */
  revertableId: string | null;
  partnerName: string;
  isPrivacyMode: boolean;
}

const VISIBLE = 12;

/**
 * Histórico dos acertos do casal (substitui o antigo "reabrir mês"). Desfazer só no
 * mais recente feito aqui; nos lotes da outra pessoa, registrar o meu lado.
 */
export const ClosureHistory: React.FC<ClosureHistoryProps> = ({
  closures,
  revertableId,
  partnerName,
  isPrivacyMode,
}) => {
  const { accounts, closureDivergences, revertClosure, registerMyClosureSide, unregisterMyClosureSide } =
    useFinancial();
  const [toRevert, setToRevert] = useState<Closure | null>(null);
  const [toUnregister, setToUnregister] = useState<Closure | null>(null);
  const [toRegister, setToRegister] = useState<Closure | null>(null);
  const [registerAccount, setRegisterAccount] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const activeAccounts = accounts.filter((a) => a.isActive);
  const list = showAll ? closures : closures.slice(0, VISIBLE);
  const labelOf = (id: string) => {
    const c = closures.find((x) => x.id === id);
    return c ? formatClosurePeriod(c.periodStart, c.periodEnd) : 'um acerto';
  };

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await action();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Pronto', done);
    } catch (err) {
      Alert.alert('Não foi possível concluir', errorMessage(err));
    } finally {
      setBusy(false);
      setToRevert(null);
      setToUnregister(null);
      setToRegister(null);
    }
  };

  const openRegister = (c: Closure) => {
    setRegisterAccount((activeAccounts.find((a) => a.isFavorite) ?? activeAccounts[0])?.id ?? null);
    setToRegister(c);
  };

  if (closures.length === 0 && closureDivergences.length === 0) return null;

  return (
    <View>
      <SectionHeader title="Acertos feitos" />

      {closureDivergences.map((d) => (
        <View key={`${d.localId}-${d.remoteId}`} style={styles.conflict}>
          <Text style={styles.conflictTitle}>Acertos em conflito</Text>
          <Text style={styles.conflictText}>
            {d.winner === 'remote'
              ? `O seu acerto de ${labelOf(d.localId)} usa gastos que ${partnerName} acertou antes. Desfaça o seu para valer o de ${partnerName}.`
              : `${capitalizeFirst(partnerName)} fez um acerto com os mesmos gastos depois do seu (${labelOf(d.localId)}). O seu vale; no aparelho de ${partnerName}, o de lá precisa ser desfeito.`}
          </Text>
        </View>
      ))}

      <Card variant="default" padding="none">
        {list.map((c, index) => {
          const mine = (c.snapshot?.origin ?? 'me') === 'me';
          const reverted = c.status === 'reverted';
          const hasNet = c.netAmount > 0 && (c.netReceiver === 'me' || c.netReceiver === 'partner');
          const needsMySide = !mine && !reverted && hasNet && !c.transferTransactionId;
          return (
            <View key={c.id} style={[styles.row, index > 0 && styles.rowDivider, reverted && styles.muted]}>
              <View style={styles.rowTop}>
                <Text style={styles.period}>{formatClosurePeriod(c.periodStart, c.periodEnd)}</Text>
                {reverted ? (
                  <Badge label="Desfeito" color={colors.textMuted} size="sm" />
                ) : !mine ? (
                  <Badge label={`Feito por ${partnerName}`} color={colors.couple} size="sm" />
                ) : c.scopeMode === 'legacy_month' ? (
                  <Badge label="Mensal" color={colors.textMuted} size="sm" />
                ) : null}
              </View>
              <Text style={styles.caption}>
                {!hasNet ? (
                  'Sem diferença'
                ) : c.netReceiver === 'me' ? (
                  <>
                    Você recebeu <MoneyText value={c.netAmount} privacy={isPrivacyMode} />
                  </>
                ) : (
                  <>
                    Você pagou <MoneyText value={c.netAmount} privacy={isPrivacyMode} />
                  </>
                )}
                {` · ${c.itemCount} ${c.itemCount === 1 ? 'despesa' : 'despesas'}`}
              </Text>
              {needsMySide && (
                <Text style={[styles.caption, styles.warn]}>
                  O seu lado ainda não foi lançado aqui: o saldo da sua conta não mudou.
                </Text>
              )}
              {!mine && !reverted && c.transferTransactionId && (
                <Text style={styles.caption}>Seu lado registrado neste aparelho.</Text>
              )}
              <View style={styles.rowActions}>
                {c.id === revertableId && (
                  <Button label="Desfazer" variant="ghost" size="sm" icon="arrow-undo" onPress={() => setToRevert(c)} />
                )}
                {needsMySide && (
                  <Button label="Registrar meu lado" variant="secondary" size="sm" icon="swap-horizontal" onPress={() => openRegister(c)} />
                )}
                {!mine && !reverted && c.transferTransactionId && (
                  <Button label="Desfazer registro" variant="ghost" size="sm" icon="arrow-undo" onPress={() => setToUnregister(c)} />
                )}
              </View>
            </View>
          );
        })}
      </Card>
      {closures.length > VISIBLE && (
        <View style={styles.more}>
          <Button
            label={showAll ? 'Mostrar menos' : `Ver todos (${closures.length})`}
            variant="ghost"
            size="sm"
            onPress={() => setShowAll(!showAll)}
          />
        </View>
      )}

      <ConfirmActionModal
        visible={toRevert !== null}
        onClose={() => setToRevert(null)}
        onConfirm={async () => {
          if (toRevert) await run(() => revertClosure(toRevert.id), 'Acerto desfeito. Os gastos voltaram para o cálculo.');
        }}
        title="Desfazer este acerto?"
        description={toRevert ? `Acerto de ${formatClosurePeriod(toRevert.periodStart, toRevert.periodEnd)}.` : ''}
        accountingEffect="As despesas voltam a ficar em aberto e o lançamento do acerto é apagado, devolvendo o saldo da conta. Depois sincronize para avisar a outra pessoa."
        confirmLabel="Desfazer acerto"
        icon="arrow-undo"
        variant="danger"
        isLoading={busy}
      />
      <ConfirmActionModal
        visible={toUnregister !== null}
        onClose={() => setToUnregister(null)}
        onConfirm={async () => {
          if (toUnregister) await run(() => unregisterMyClosureSide(toUnregister.id), 'Registro desfeito.');
        }}
        title="Desfazer o registro do seu lado?"
        description="O acerto feito pela outra pessoa continua valendo; só o lançamento neste aparelho é apagado."
        accountingEffect="O saldo da conta volta ao que era antes do registro."
        confirmLabel="Desfazer registro"
        icon="arrow-undo"
        variant="warning"
        isLoading={busy}
      />

      <ModalSheet
        visible={toRegister !== null}
        onClose={() => setToRegister(null)}
        title="Registrar meu lado"
        subtitle={toRegister ? `Acerto de ${formatClosurePeriod(toRegister.periodStart, toRegister.periodEnd)}` : undefined}
      >
        {toRegister && (
          <View style={styles.sheet}>
            <Text style={styles.body}>
              {toRegister.netReceiver === 'me' ? (
                <>
                  Lança aqui o recebimento de <MoneyText value={toRegister.netAmount} privacy={isPrivacyMode} /> de{' '}
                  {partnerName}. Em qual conta entrou?
                </>
              ) : (
                <>
                  Lança aqui o pagamento de <MoneyText value={toRegister.netAmount} privacy={isPrivacyMode} /> para{' '}
                  {partnerName}. De qual conta saiu?
                </>
              )}
            </Text>
            <View style={styles.chips}>
              {activeAccounts.map((a) => (
                <Chip
                  key={a.id}
                  label={a.name}
                  color={colors.couple}
                  selected={a.id === registerAccount}
                  onPress={() => setRegisterAccount(a.id)}
                />
              ))}
            </View>
            <Button
              label="Registrar"
              icon="checkmark"
              fullWidth
              loading={busy}
              disabled={!registerAccount}
              onPress={() =>
                registerAccount &&
                void run(
                  () =>
                    registerMyClosureSide(toRegister.id, {
                      accountId: registerAccount,
                      date: getTodayDateString(),
                    }),
                  'Seu lado do acerto foi lançado.'
                )
              }
            />
          </View>
        )}
      </ModalSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: spacing[8],
    paddingVertical: spacing[6],
    gap: spacing[2],
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  muted: {
    opacity: 0.55,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[4],
  },
  period: {
    ...typography.text.bodyStrong,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  warn: {
    color: colors.warning,
  },
  rowActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
  more: {
    alignSelf: 'center',
    marginTop: spacing[4],
  },
  conflict: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing[6],
    marginBottom: spacing[6],
    gap: spacing[2],
  },
  conflictTitle: {
    ...typography.text.bodyStrong,
    color: colors.danger,
  },
  conflictText: {
    ...typography.text.caption,
    color: colors.textPrimary,
  },
  sheet: {
    gap: spacing[8],
  },
  body: {
    ...typography.text.body,
    color: colors.textPrimary,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
});
