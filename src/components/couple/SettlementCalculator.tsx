import React, { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { formatClosurePeriod } from '../../domain/closures';
import { useSettlementPreview } from '../../hooks/useSettlementPreview';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatCurrency, formatMonthYearBR, formatPercentage, maskValue } from '../../utils/formatters';
import { Columns } from '../Columns';
import { ConfirmActionModal, MoneyText, SectionHeader } from '../ui';
import { errorMessage } from '../wallet/sheetStyles';
import { ClosureHistory } from './ClosureHistory';
import { PixSheet } from './PixSheet';
import { SettlementResultCard } from './SettlementResultCard';
import { SettlementScopeCard } from './SettlementScopeCard';
import { SharedExpenseList } from './SharedExpenseList';

interface SettlementCalculatorProps {
  partnerName: string;
}

/**
 * Aba "Cálculo do ajuste" de A Dois: escolhe o lote (em aberto até uma data ou
 * período), mostra a conta detalhada e os itens por mês, confirma o acerto e
 * guarda o histórico (desfazer o mais recente; registrar o meu lado).
 */
export const SettlementCalculator: React.FC<SettlementCalculatorProps> = ({ partnerName }) => {
  const { isPrivacyMode } = useFinancial();
  const s = useSettlementPreview();
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [pixVisible, setPixVisible] = useState(false);
  const money = (value: number) => maskValue(formatCurrency(value), isPrivacyMode);
  const { preview } = s;

  const handleConfirm = async () => {
    try {
      await s.confirm();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setConfirmVisible(false);
      Alert.alert(
        'Acerto registrado',
        s.hasNet
          ? 'O lançamento do acerto foi criado e as despesas ficaram travadas. Sincronize para avisar a outra pessoa.'
          : 'As despesas ficaram marcadas como acertadas. Sincronize para avisar a outra pessoa.'
      );
    } catch (err) {
      setConfirmVisible(false);
      Alert.alert('Não foi possível registrar o acerto', errorMessage(err));
    }
  };

  const period =
    preview.periodStart && preview.periodEnd ? formatClosurePeriod(preview.periodStart, preview.periodEnd) : '';
  const effect = !s.hasNet
    ? 'Não há valor a transferir: as despesas só ficam marcadas como acertadas.'
    : preview.netReceiver === 'me'
      ? `Entra uma transferência de ${money(preview.netAmount)} em ${s.account?.name ?? 'sua conta'} (recebido de ${partnerName}).`
      : `Sai uma transferência de ${money(preview.netAmount)} de ${s.account?.name ?? 'sua conta'} (pago para ${partnerName}).`;

  return (
    <>
      <Columns
        left={
          <>
            <SettlementScopeCard
              mode={s.mode}
              onModeChange={s.setMode}
              until={s.until}
              rangeStart={s.rangeStart}
              rangeEnd={s.rangeEnd}
              openCount={s.openCount}
              onChangeDate={(field, day) => {
                if (field === 'until') s.setUntil(day);
                else if (field === 'start') s.setRangeStart(day);
                else s.setRangeEnd(day);
              }}
            />

            {s.isLoading ? (
              <View style={styles.loading}>
                <ActivityIndicator color={colors.coupleLight} />
              </View>
            ) : (
              <SettlementResultCard
                s={s}
                partnerName={partnerName}
                isPrivacyMode={isPrivacyMode}
                onConfirm={() => setConfirmVisible(true)}
                onPix={() => setPixVisible(true)}
              />
            )}
          </>
        }
        right={
          <>
            {(s.isLoading ? [] : s.groups).map((g) => (
              <View key={g.monthKey}>
                <SectionHeader
                  title={`${formatMonthYearBR(g.monthKey)} · você ${formatPercentage(g.myWeightPct, 2)}`}
                  right={<MoneyText value={g.total} privacy={isPrivacyMode} style={styles.groupTotal} />}
                />
                <SharedExpenseList
                  transactions={g.items}
                  monthMyPct={g.myWeightPct}
                  partnerName={partnerName}
                  isPrivacyMode={isPrivacyMode}
                />
              </View>
            ))}

            <ClosureHistory
              closures={s.coupleClosures}
              revertableId={s.revertableId}
              partnerName={partnerName}
              isPrivacyMode={isPrivacyMode}
            />
          </>
        }
      />

      <PixSheet
        visible={pixVisible}
        onClose={() => setPixVisible(false)}
        direction={preview.netReceiver === 'me' ? 'receive' : 'pay'}
        amount={preview.netAmount}
        partnerName={partnerName}
        isPrivacyMode={isPrivacyMode}
      />
      <ConfirmActionModal
        visible={confirmVisible}
        onClose={() => setConfirmVisible(false)}
        onConfirm={handleConfirm}
        title="Confirmar o acerto?"
        description={`${preview.itemCount} ${preview.itemCount === 1 ? 'despesa' : 'despesas'} de ${period}.`}
        accountingEffect={`${effect} Valor, data, conta e divisão dessas despesas ficam travados até você desfazer o acerto.`}
        confirmLabel="Confirmar acerto"
        icon="checkmark-done"
        variant="warning"
        isLoading={s.isConfirming}
      />
    </>
  );
};

const styles = StyleSheet.create({
  loading: {
    paddingVertical: spacing[16],
    minHeight: layout.touchTarget,
    alignItems: 'center',
  },
  groupTotal: {
    ...typography.monetary.body,
    color: colors.textSecondary,
  },
});
