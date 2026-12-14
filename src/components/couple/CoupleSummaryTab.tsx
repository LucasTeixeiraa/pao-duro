import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { useDatabase } from '../../db/DatabaseContext';
import { useSheet } from '../../hooks/useSheet';
import { CoupleSyncService } from '../../services/coupleSyncService';
import { GoogleDriveService } from '../../services/googleDriveService';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatPercentage } from '../../utils/formatters';
import { CoupleSyncPairingModal } from './CoupleSyncPairingModal';
import { Button, Card, CardDivider, Chip, MoneyText, SectionHeader } from '../ui';
import { errorMessage } from '../wallet/sheetStyles';
import { CoupleGoalsSection } from './CoupleGoalsSection';
import { IncomeSheet } from './IncomeSheet';
import { SharedExpenseList } from './SharedExpenseList';

type WeightPreset = 'proportional' | 'equal' | 'allPartner' | 'allMe';

interface CoupleSummaryTabProps {
  monthKey: string;
  partnerName: string;
  /** Abre a aba "Cálculo do ajuste" */
  onOpenCalculator: () => void;
}

/**
 * Aba "Resumo" de A Dois: quanto cada um pagou no mês, rendas e rateio, metas,
 * sincronização e as despesas divididas do mês.
 */
export const CoupleSummaryTab: React.FC<CoupleSummaryTabProps> = ({
  monthKey,
  partnerName,
  onOpenCalculator,
}) => {
  const router = useRouter();
  const { db } = useDatabase();
  const {
    sharedSummary,
    loadSharedSummary,
    updateCoupleSettlement,
    selectedMonthTransactions,
    refreshSharedAccountStatus,
    reloadAllData,
    isPrivacyMode,
  } = useFinancial();

  const incomeSheet = useSheet();
  const [pairingVisible, setPairingVisible] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    void loadSharedSummary(monthKey);
  }, [monthKey, loadSharedSummary]);

  const settlement = sharedSummary?.settlement;
  const myPct = settlement?.myWeightPct ?? 50;
  const partnerPct = settlement?.partnerWeightPct ?? 50;
  const manual = settlement?.isManualWeight ?? false;
  const receiver = sharedSummary?.netReceiver ?? 'none';
  const myIncome = settlement?.myOverrideIncome ?? settlement?.myCalculatedIncome ?? 0;
  const partnerIncome = settlement?.partnerIncome ?? 0;

  const sharedTransactions = useMemo(
    () => selectedMonthTransactions.filter((tx) => tx.isShared),
    [selectedMonthTransactions]
  );
  const openInMonth = sharedTransactions.filter((tx) => !tx.settlementId).length;
  // Mês quitado = tem despesas divididas e todas já entraram em algum acerto
  const settled = sharedTransactions.length > 0 && openInMonth === 0;

  const applyPreset = useCallback(
    async (preset: WeightPreset) => {
      void Haptics.selectionAsync();
      try {
        if (preset === 'proportional') {
          await updateCoupleSettlement(monthKey, { isManualWeight: false });
        } else {
          const mine = preset === 'equal' ? 50 : preset === 'allMe' ? 100 : 0;
          await updateCoupleSettlement(monthKey, {
            isManualWeight: true,
            myWeightPct: mine,
            partnerWeightPct: 100 - mine,
          });
        }
        await loadSharedSummary(monthKey);
      } catch (err) {
        Alert.alert('Não foi possível mudar o rateio', errorMessage(err));
      }
    },
    [monthKey, updateCoupleSettlement, loadSharedSummary]
  );

  const handleSync = async () => {
    if (!db) return;
    const token = await GoogleDriveService.getAccessToken(db);
    if (!token) {
      Alert.alert(
        'Google Drive desconectado',
        'Conecte o Google Drive em Ajustes para sincronizar com a outra pessoa.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Abrir Ajustes', onPress: () => router.push('/settings') },
        ]
      );
      return;
    }
    setIsSyncing(true);
    try {
      const result = await CoupleSyncService.syncNow(db, token);
      await reloadAllData();
      await loadSharedSummary(monthKey);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const lines = [
        result.mergedCount > 0
          ? `${result.mergedCount} ${result.mergedCount === 1 ? 'novidade' : 'novidades'} de ${partnerName} (lançamentos e metas).`
          : 'Tudo em dia: nada novo para receber.',
      ];
      const c = result.closures;
      if (c && c.inserted > 0) {
        lines.push(`${partnerName} confirmou ${c.inserted === 1 ? 'um acerto' : `${c.inserted} acertos`}. Veja em Cálculo do ajuste.`);
      }
      if (c && c.reverted > 0) {
        lines.push(
          `${partnerName} desfez ${c.reverted === 1 ? 'um acerto' : `${c.reverted} acertos`}; os gastos voltaram para o cálculo.` +
            (c.revertedWithTransfer > 0
              ? ` O lançamento que você tinha registrado do seu lado foi apagado e o saldo da conta voltou.`
              : '')
        );
      }
      if (c && c.divergences > 0) {
        lines.push('Há acertos em conflito entre os dois aparelhos. Confira em Cálculo do ajuste.');
      }
      if (result.conflicts > 0) {
        lines.push(
          `${partnerName} mudou ou excluiu ${result.conflicts === 1 ? 'um gasto que já está' : `${result.conflicts} gastos que já estão`} num acerto confirmado aqui. Nada foi alterado: para aceitar, desfaça o acerto em Cálculo do ajuste e sincronize de novo.`
        );
      }
      Alert.alert('Sincronizado', lines.join('\n\n'));
    } catch (err) {
      Alert.alert('Não foi possível sincronizar', errorMessage(err));
    } finally {
      setIsSyncing(false);
    }
  };

  let headline = 'Tudo em dia';
  let detail = 'Ninguém deve nada neste mês.';
  let tint: string = colors.coupleLight;
  if (settled) {
    headline = 'Mês quitado';
    detail = 'Todas as despesas divididas deste mês já entraram em um acerto.';
    tint = colors.income;
  } else if (receiver === 'me') {
    detail = `Neste mês você pagou a mais; ${partnerName} deve a diferença.`;
    tint = colors.income;
  } else if (receiver === 'partner') {
    detail = `Neste mês ${partnerName} pagou a mais; você deve a diferença.`;
    tint = colors.expense;
  }

  return (
    <>
      <Card variant="highlight" accent={colors.couple}>
        <Text style={[styles.overline, { color: colors.coupleLight }]}>Acerto do mês</Text>
        <Text style={[styles.headline, { color: tint }]} numberOfLines={1} adjustsFontSizeToFit>
          {!settled && receiver === 'me' ? (
            <>
              Você recebe <MoneyText value={sharedSummary?.netAmount ?? 0} privacy={isPrivacyMode} />
            </>
          ) : !settled && receiver === 'partner' ? (
            <>
              Você paga <MoneyText value={sharedSummary?.netAmount ?? 0} privacy={isPrivacyMode} />
            </>
          ) : (
            headline
          )}
        </Text>
        <Text style={styles.caption}>{detail}</Text>
        <CardDivider style={styles.divider} />
        <View style={styles.metrics}>
          <View style={styles.metric}>
            <Text style={styles.caption}>Dividido</Text>
            <MoneyText value={sharedSummary?.totalShared ?? 0} privacy={isPrivacyMode} style={styles.metricValue} />
          </View>
          <View style={styles.metric}>
            <Text style={styles.caption}>Você pagou</Text>
            <MoneyText value={sharedSummary?.myPaid ?? 0} privacy={isPrivacyMode} style={styles.metricValue} />
          </View>
          <View style={styles.metric}>
            <Text style={styles.caption} numberOfLines={1}>
              {partnerName} pagou
            </Text>
            <MoneyText value={sharedSummary?.partnerPaid ?? 0} privacy={isPrivacyMode} style={styles.metricValue} />
          </View>
        </View>
        <View style={styles.actions}>
          <Button label="Calcular o ajuste" icon="calculator-outline" fullWidth onPress={onOpenCalculator} />
        </View>
      </Card>

      <Card variant="default">
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <Text style={styles.title}>Rateio do mês</Text>
            <Text style={styles.caption}>
              {manual ? 'Definido à mão' : 'Proporcional às rendas'}
            </Text>
          </View>
          <Button label="Rendas" variant="ghost" size="sm" icon="pencil" onPress={() => incomeSheet.open()} />
        </View>

        <View style={styles.bar} accessibilityLabel={`Você ${formatPercentage(myPct, 2)}, ${partnerName} ${formatPercentage(partnerPct, 2)}`}>
          <View style={[styles.barMine, { flex: Math.max(0.01, myPct) }]} />
          <View style={[styles.barPartner, { flex: Math.max(0.01, partnerPct) }]} />
        </View>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.caption}>Você · {formatPercentage(myPct, 2)}</Text>
            <MoneyText value={myIncome} privacy={isPrivacyMode} style={styles.metricValue} />
          </View>
          <View style={styles.right}>
            <Text style={styles.caption} numberOfLines={1}>
              {partnerName} · {formatPercentage(partnerPct, 2)}
            </Text>
            {partnerIncome > 0 ? (
              <MoneyText value={partnerIncome} privacy={isPrivacyMode} style={styles.metricValue} />
            ) : (
              <Text style={styles.metricValue}>Não informada</Text>
            )}
          </View>
        </View>

        <View style={styles.chips}>
          <Chip label="Proporcional" color={colors.couple} selected={!manual} onPress={() => void applyPreset('proportional')} />
          <Chip label="50/50" color={colors.couple} selected={manual && myPct === 50} onPress={() => void applyPreset('equal')} />
          <Chip label="Tudo meu" color={colors.couple} selected={manual && myPct === 100} onPress={() => void applyPreset('allMe')} />
          <Chip label={`Tudo de ${partnerName}`} color={colors.couple} selected={manual && myPct === 0} onPress={() => void applyPreset('allPartner')} />
        </View>
        <View style={styles.rulesButton}>
          <Button
            label="Regras de divisão"
            variant="ghost"
            size="sm"
            icon="git-branch-outline"
            onPress={() => router.push('/split-rules')}
          />
        </View>
      </Card>

      <CoupleGoalsSection
        myIncome={myIncome}
        partnerIncome={partnerIncome}
        partnerName={partnerName}
        isPrivacyMode={isPrivacyMode}
      />

      <View style={styles.syncRow}>
        <Button
          label={isSyncing ? 'Sincronizando' : 'Sincronizar'}
          variant="secondary"
          icon="cloud-upload-outline"
          loading={isSyncing}
          onPress={() => void handleSync()}
        />
        <Button label="Pareamento" variant="ghost" icon="qr-code-outline" onPress={() => setPairingVisible(true)} />
      </View>

      <View>
        <SectionHeader title={`Despesas divididas (${sharedTransactions.length})`} />
        <SharedExpenseList
          transactions={sharedTransactions}
          monthMyPct={myPct}
          partnerName={partnerName}
          isPrivacyMode={isPrivacyMode}
        />
      </View>

      <IncomeSheet
        key={`income-${incomeSheet.sheetKey}`}
        visible={incomeSheet.visible}
        monthKey={monthKey}
        partnerName={partnerName}
        onClose={incomeSheet.close}
      />
      <CoupleSyncPairingModal
        visible={pairingVisible}
        onClose={() => {
          setPairingVisible(false);
          // Pode ter despareado dentro da folha: a seção some se não houver mais vínculo
          void refreshSharedAccountStatus();
        }}
        onPairingComplete={() => void refreshSharedAccountStatus()}
      />
    </>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  right: {
    alignItems: 'flex-end',
    flexShrink: 1,
  },
  overline: {
    ...typography.text.overline,
  },
  headline: {
    ...typography.monetary.title,
    marginTop: spacing[2],
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    marginVertical: spacing[6],
  },
  metrics: {
    flexDirection: 'row',
    gap: spacing[6],
  },
  metric: {
    flex: 1,
  },
  metricValue: {
    ...typography.monetary.body,
    color: colors.textPrimary,
  },
  actions: {
    marginTop: spacing[7],
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[6],
  },
  bar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: radius.full,
    overflow: 'hidden',
    marginVertical: spacing[6],
    gap: 2,
  },
  barMine: {
    backgroundColor: colors.primary,
  },
  barPartner: {
    backgroundColor: colors.couple,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
    marginTop: spacing[7],
  },
  rulesButton: {
    alignSelf: 'flex-start',
    marginTop: spacing[5],
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
});
