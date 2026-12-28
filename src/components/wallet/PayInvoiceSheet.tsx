import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { colors } from '../../theme/colors';
import { CreditCard } from '../../types';
import { InvoiceInfo, formatDayMonth } from '../../utils/billing';
import { fromCents, toCents } from '../../utils/currencyMath';
import { formatCurrency, formatDateOnlyBR, getTodayDateString, maskValue } from '../../utils/formatters';
import { DateTimePickerModal } from '../DateTimePickerModal';
import { Button, Card, FieldRow, ModalSheet, MoneyField, TextField } from '../ui';
import { AccountChips } from './AccountChips';
import { errorMessage, sheetStyles } from './sheetStyles';

export interface PayInvoiceTarget {
  card: CreditCard;
  invoice: InvoiceInfo;
}

interface PayInvoiceSheetProps {
  visible: boolean;
  target: PayInvoiceTarget | null;
  onClose: () => void;
}

/** Paga (no todo ou em parte) uma fatura: abate da fatura e debita a conta escolhida. */
export const PayInvoiceSheet: React.FC<PayInvoiceSheetProps> = ({ visible, target, onClose }) => {
  const { activeAccounts, payCardInvoice, isPrivacyMode } = useFinancial();
  const card = target?.card;
  const invoice = target?.invoice;

  // Modo privacidade: não pré-preenche o valor da fatura para não expor com o teclado aberto
  const [cents, setCents] = useState(isPrivacyMode ? 0 : toCents(invoice?.remaining ?? 0));
  const [accountId, setAccountId] = useState<string | undefined>(
    card?.accountId ?? activeAccounts[0]?.id
  );
  const [date, setDate] = useState(getTodayDateString);
  const [note, setNote] = useState('');
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const account = activeAccounts.find((a) => a.id === accountId);
  const amount = fromCents(cents);
  const shortfall = account ? amount - account.balance : 0;

  const handleConfirm = async () => {
    if (!card || !invoice) return;
    if (amount <= 0) {
      Alert.alert('Falta o valor', 'Informe um valor maior que zero.');
      return;
    }
    if (!account) {
      Alert.alert('Falta a conta', 'Selecione a conta de onde o pagamento sai.');
      return;
    }
    setSaving(true);
    try {
      await payCardInvoice({
        creditCardId: card.id,
        invoiceId: invoice.id,
        amount,
        date,
        note: note.trim() || 'Pagamento de fatura',
        accountId: account.id,
        invoiceMeta: {
          periodStart: invoice.cycle.periodStart,
          periodEnd: invoice.cycle.periodEnd,
          dueDate: invoice.cycle.dueDate,
          totalAmount: invoice.total,
        },
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível registrar o pagamento', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ModalSheet
        visible={visible}
        onClose={onClose}
        title="Pagar fatura"
        subtitle={
          card && invoice
            ? `${card.name} · ${invoice.cycle.cycleLabel} · vence ${formatDayMonth(invoice.cycle.dueDate)}`
            : undefined
        }
      >
        <View style={sheetStyles.form}>
          <MoneyField
            label="Valor do pagamento"
            hint={
              invoice
                ? `Falta pagar ${maskValue(formatCurrency(invoice.remaining), isPrivacyMode)} desta fatura.`
                : undefined
            }
            cents={cents}
            onChangeCents={setCents}
          />
          <AccountChips
            label="Sai da conta"
            hint={
              shortfall > 0
                ? `O saldo fica negativo em ${maskValue(formatCurrency(shortfall), isPrivacyMode)}.`
                : 'O valor é debitado do saldo desta conta.'
            }
            accounts={activeAccounts}
            value={accountId}
            onChange={setAccountId}
            showBalance
            isPrivacyMode={isPrivacyMode}
          />
          <Card variant="default" padding="none">
            <FieldRow
              label="Data do pagamento"
              value={formatDateOnlyBR(date)}
              icon="calendar-outline"
              color={colors.secondary}
              onPress={() => setDatePickerVisible(true)}
            />
          </Card>
          <TextField
            label="Observação (opcional)"
            value={note}
            onChangeText={setNote}
            maxLength={80}
          />
          <Button
            label="Confirmar pagamento"
            icon="checkmark-circle-outline"
            size="lg"
            fullWidth
            loading={saving}
            disabled={cents <= 0}
            onPress={() => void handleConfirm()}
          />
        </View>
      </ModalSheet>
      <DateTimePickerModal
        dateOnly
        visible={datePickerVisible}
        initialDateTime={`${date}T12:00`}
        onClose={() => setDatePickerVisible(false)}
        onConfirm={(value) => {
          setDate(value.slice(0, 10));
          setDatePickerVisible(false);
        }}
      />
    </>
  );
};
