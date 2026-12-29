import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { colors, swatches, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { PaymentMethod } from '../../types';
import { isCreditMethodName } from '../../utils/billing';
import { Button, ColorSwatches, Field, TextField } from '../ui';
import { AccountChips } from '../wallet/AccountChips';
import { errorMessage, sheetStyles } from '../wallet/sheetStyles';

const ICONS = [
  { name: 'flash-outline', label: 'Raio' },
  { name: 'card-outline', label: 'Cartão' },
  { name: 'wallet-outline', label: 'Carteira' },
  { name: 'cash-outline', label: 'Dinheiro' },
  { name: 'restaurant-outline', label: 'Refeição' },
  { name: 'business-outline', label: 'Banco' },
  { name: 'receipt-outline', label: 'Boleto' },
  { name: 'phone-portrait-outline', label: 'Celular' },
  { name: 'gift-outline', label: 'Presente' },
] as const;

interface PaymentMethodFormProps {
  /** Forma em edição; `null` cria uma nova */
  method: PaymentMethod | null;
  onDone: () => void;
  /** Pede a exclusão (confirmada fora, no ConfirmActionModal). Ausente = é a única que resta */
  onRequestDelete?: (method: PaymentMethod) => void;
}

/** Criar ou editar uma forma de pagamento, com a conta de onde o dinheiro sai por padrão. */
export const PaymentMethodForm: React.FC<PaymentMethodFormProps> = ({ method, onDone, onRequestDelete }) => {
  const { activeAccounts, paymentMethods, addPaymentMethod, updatePaymentMethod, setFavoritePaymentMethod } =
    useFinancial();
  const [name, setName] = useState(method?.name ?? '');
  const [icon, setIcon] = useState<string>(method?.icon ?? 'card-outline');
  const [color, setColor] = useState<string>(method?.color ?? swatches[0]);
  const [accountId, setAccountId] = useState<string | undefined>(method?.accountId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isCredit = isCreditMethodName(name);

  const save = async () => {
    const clean = name.trim();
    if (!clean) {
      setError('Dê um nome para a forma de pagamento.');
      return;
    }
    if (paymentMethods.some((p) => p.id !== method?.id && p.name.trim().toLowerCase() === clean.toLowerCase())) {
      setError('Já existe uma forma de pagamento com esse nome.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const data = { name: clean, icon, color, accountId: isCredit ? undefined : accountId };
      if (method) await updatePaymentMethod({ ...method, ...data });
      else await addPaymentMethod({ ...data, isFavorite: paymentMethods.length === 0 });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onDone();
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível salvar.'));
    } finally {
      setSaving(false);
    }
  };

  const makeFavorite = async () => {
    if (!method) return;
    await setFavoritePaymentMethod(method.id);
    onDone();
  };

  return (
    <View style={sheetStyles.form}>
      <TextField label="Nome" value={name} onChangeText={setName} placeholder="Ex.: Vale Refeição" maxLength={30} />

      {isCredit ? (
        <Field label="Sai da conta">
          <Text style={styles.note}>
            Compra no crédito entra na fatura do cartão. A conta só é descontada quando você paga a fatura.
          </Text>
        </Field>
      ) : (
        <AccountChips
          label="Sai da conta"
          hint="Já vem preenchida ao lançar com esta forma. Você pode trocar em cada lançamento."
          accounts={activeAccounts}
          value={accountId}
          onChange={setAccountId}
          allowNone
        />
      )}

      <Field label="Ícone">
        <View style={styles.icons}>
          {ICONS.map((option) => {
            const selected = icon === option.name;
            return (
              <TouchableOpacity
                key={option.name}
                style={[styles.icon, selected && { borderColor: color, backgroundColor: withAlpha(color, 0.16) }]}
                onPress={() => setIcon(option.name)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Ícone ${option.label}`}
              >
                <Ionicons name={option.name} size={layout.iconMd} color={selected ? color : colors.textSecondary} />
              </TouchableOpacity>
            );
          })}
        </View>
      </Field>
      <ColorSwatches value={color} onChange={setColor} />

      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label={method ? 'Salvar alterações' : 'Criar forma de pagamento'}
        icon="checkmark"
        size="lg"
        fullWidth
        loading={saving}
        onPress={save}
      />
      {method && !method.isFavorite ? (
        <Button label="Deixar como preferida" icon="star-outline" variant="secondary" fullWidth onPress={makeFavorite} />
      ) : null}
      {method && onRequestDelete ? (
        <Button
          label="Excluir forma de pagamento"
          icon="trash-outline"
          variant="ghostDanger"
          fullWidth
          disabled={saving}
          onPress={() => onRequestDelete(method)}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  note: { ...typography.text.body, color: colors.textSecondary },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] },
  icon: {
    width: layout.touchTarget,
    height: layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  error: { ...typography.text.caption, color: colors.expense },
});
