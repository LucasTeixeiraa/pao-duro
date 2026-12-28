import React, { useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { fromCents, toCents } from '../../utils/currencyMath';
import { Button, ModalSheet, MoneyField, MoneyText } from '../ui';
import { errorMessage, sheetStyles } from '../wallet/sheetStyles';

interface IncomeSheetProps {
  visible: boolean;
  monthKey: string;
  partnerName: string;
  onClose: () => void;
}

/** Rendas do mês, que definem o rateio proporcional das despesas divididas. */
export const IncomeSheet: React.FC<IncomeSheetProps> = ({ visible, monthKey, partnerName, onClose }) => {
  const { sharedSummary, updateCoupleSettlement, loadSharedSummary, isPrivacyMode } = useFinancial();
  const settlement = sharedSummary?.settlement;
  const calculated = settlement?.myCalculatedIncome ?? 0;
  const hasOverride = settlement?.myOverrideIncome !== undefined && settlement?.myOverrideIncome !== null;

  const [automatic, setAutomatic] = useState(!hasOverride);
  // Modo privacidade: não pré-preenche as rendas para não expor valores ao abrir a folha
  const [myCents, setMyCents] = useState(
    isPrivacyMode ? 0 : toCents(settlement?.myOverrideIncome ?? calculated)
  );
  const [partnerCents, setPartnerCents] = useState(
    isPrivacyMode ? 0 : toCents(settlement?.partnerIncome ?? 0)
  );
  const [myTouched, setMyTouched] = useState(!isPrivacyMode);
  const [partnerTouched, setPartnerTouched] = useState(!isPrivacyMode);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const nextPartnerIncome = partnerTouched
        ? fromCents(partnerCents)
        : (settlement?.partnerIncome ?? 0);
      const nextMyOverride = automatic
        ? null
        : myTouched
          ? fromCents(myCents)
          : (settlement?.myOverrideIncome ?? null);
      await updateCoupleSettlement(monthKey, {
        partnerIncome: nextPartnerIncome,
        // null volta para a renda calculada pelas receitas do mês
        myOverrideIncome: nextMyOverride,
      });
      await loadSharedSummary(monthKey);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível salvar as rendas', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Rendas do mês"
      subtitle="Quem ganha mais paga uma fatia maior das despesas divididas"
    >
      <View style={sheetStyles.form}>
        <View style={styles.switchRow}>
          <View style={sheetStyles.flex}>
            <Text style={styles.switchTitle}>Usar minhas receitas do mês</Text>
            <Text style={styles.switchHint}>
              Soma das receitas lançadas, sem reembolsos:{' '}
              <MoneyText value={calculated} privacy={isPrivacyMode} />
            </Text>
          </View>
          <Switch
            value={automatic}
            onValueChange={setAutomatic}
            trackColor={{ false: colors.border, true: colors.primaryDark }}
            thumbColor={automatic ? colors.primaryLight : colors.textMuted}
            accessibilityLabel="Usar minhas receitas do mês como renda"
          />
        </View>
        {!automatic ? (
          <MoneyField
            label="Minha renda"
            hint={
              isPrivacyMode && !myTouched
                ? 'Valor atual oculto pelo modo privacidade.'
                : 'Sem renda? Deixe zerado: a divisão passa toda para quem tem.'
            }
            cents={myCents}
            onChangeCents={(value) => {
              setMyTouched(true);
              setMyCents(value);
            }}
          />
        ) : null}
        <MoneyField
          label={`Renda de ${partnerName}`}
          hint={
            isPrivacyMode && !partnerTouched
              ? 'Valor atual oculto pelo modo privacidade. Digite para alterar.'
              : 'Vem da sincronização quando a outra pessoa informa; você também pode digitar.'
          }
          cents={partnerCents}
          onChangeCents={(value) => {
            setPartnerTouched(true);
            setPartnerCents(value);
          }}
        />
        <Button
          label="Salvar rendas"
          icon="checkmark"
          size="lg"
          fullWidth
          loading={saving}
          onPress={() => void handleSave()}
        />
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
  },
  switchTitle: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  switchHint: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
});
