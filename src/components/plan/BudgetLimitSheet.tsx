import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { Category } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { Button, ModalSheet, MoneyField } from '../ui';
import { errorMessage, sheetStyles } from '../wallet/sheetStyles';

interface BudgetLimitSheetProps {
  visible: boolean;
  category: Category | null;
  onClose: () => void;
  /** Abre Categorias, onde o teto também pode ser removido */
  onMoreOptions: () => void;
}

/** Edita o teto mensal de uma categoria direto do Planejar. */
export const BudgetLimitSheet: React.FC<BudgetLimitSheetProps> = ({
  visible,
  category,
  onClose,
  onMoreOptions,
}) => {
  const { updateCategory, isPrivacyMode, notificationPrefs } = useFinancial();
  const currentCents = toCents(category?.budgetLimit ?? 0);
  const [cents, setCents] = useState(currentCents);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!category) return;
    setSaving(true);
    try {
      await updateCategory({ ...category, budgetLimit: fromCents(cents) });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível salvar o teto', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet visible={visible} onClose={onClose} title="Teto do mês" subtitle={category?.name}>
      <View style={sheetStyles.form}>
        <MoneyField
          label="Limite mensal"
          hint={
            notificationPrefs.budgetAlertsEnabled
              ? 'Vale para todos os meses. Você recebe um aviso aos 80% e aos 100%.'
              : 'Vale para todos os meses.'
          }
          cents={cents}
          onChangeCents={setCents}
          // Modo Privacidade: o teto atual fica mascarado até tocar no campo
          concealed={isPrivacyMode}
          autoFocus={!isPrivacyMode}
        />
        <Button
          label="Salvar teto"
          icon="checkmark"
          size="lg"
          fullWidth
          loading={saving}
          disabled={cents <= 0 || cents === currentCents}
          onPress={() => void handleSave()}
        />
        <Button
          label="Abrir Categorias"
          variant="ghost"
          fullWidth
          onPress={() => {
            onClose();
            onMoreOptions();
          }}
        />
      </View>
    </ModalSheet>
  );
};
