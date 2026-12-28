import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { colors, swatches } from '../../theme/colors';
import { SavingsGoal } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { formatDateOnlyBR } from '../../utils/formatters';
import { DateTimePickerModal } from '../DateTimePickerModal';
import { Button, Card, ColorSwatches, FieldRow, ModalSheet, MoneyField, TextField } from '../ui';
import { AccountChips } from './AccountChips';
import { errorMessage, sheetStyles } from './sheetStyles';

interface VaultFormSheetProps {
  visible: boolean;
  /** Caixinha em edição; `null` cria uma nova */
  vault: SavingsGoal | null;
  onClose: () => void;
}

/**
 * Criar ou editar uma caixinha/meta. "Já guardado" é um ajuste manual (saldo
 * inicial, rendimentos); para mover dinheiro entre conta e caixinha use Transferir.
 */
export const VaultFormSheet: React.FC<VaultFormSheetProps> = ({ visible, vault, onClose }) => {
  const { activeAccounts, addSavingsGoal, updateSavingsGoal, isPrivacyMode } = useFinancial();
  // Editando com o Modo Privacidade: valores ficam mascarados até o toque
  const concealed = isPrivacyMode && !!vault;
  // Caixinha de despesa anual: meta, prazo e valor do mês vêm da fixa; só o dia muda
  const provisioned = !!vault?.provisionFixedId;
  const [name, setName] = useState(vault?.name ?? '');
  const [targetCents, setTargetCents] = useState(toCents(vault?.targetAmount ?? 0));
  const [savedCents, setSavedCents] = useState(toCents(vault?.currentAmount ?? 0));
  const [accountId, setAccountId] = useState<string | undefined>(
    vault ? vault.accountId : activeAccounts[0]?.id
  );
  const [yieldLabel, setYieldLabel] = useState(vault?.yieldLabel ?? '');
  const [targetDate, setTargetDate] = useState<string | undefined>(vault?.targetDate);
  // Aporte programado: valor fixo por mês e dia; a conta de origem é a vinculada
  const [autoCents, setAutoCents] = useState(toCents(vault?.autoAmount ?? 0));
  const [autoDay, setAutoDay] = useState(vault?.autoDay ? String(vault.autoDay) : '5');
  const [color, setColor] = useState<string>(vault?.color ?? swatches[2]);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Falta o nome', 'Dê um nome para a caixinha (ex.: Reserva, Viagem).');
      return;
    }
    const target = fromCents(targetCents);
    const saved = fromCents(savedCents);
    const day = parseInt(autoDay, 10);
    const scheduled = provisioned || autoCents > 0;
    if (scheduled && !(day >= 1 && day <= 31)) {
      Alert.alert('Dia inválido', 'Escolha um dia de 1 a 31 para guardar todo mês.');
      return;
    }
    const fields = {
      name: name.trim(),
      targetAmount: target,
      currentAmount: saved,
      accountId,
      yieldLabel: yieldLabel.trim() || undefined,
      targetDate,
      color,
      isCompleted: target > 0 && saved >= target,
      autoAmount: provisioned ? vault?.autoAmount : autoCents > 0 ? fromCents(autoCents) : undefined,
      autoDay: scheduled ? day : undefined,
      autoAccountId: scheduled ? accountId : undefined,
    };
    setSaving(true);
    try {
      if (vault) {
        await updateSavingsGoal({ ...vault, ...fields });
      } else {
        await addSavingsGoal({ ...fields, icon: 'cube-outline' });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível salvar a caixinha', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ModalSheet
        visible={visible}
        onClose={onClose}
        title={vault ? 'Editar caixinha' : 'Nova caixinha'}
        subtitle={vault ? vault.name : 'Dinheiro guardado com um objetivo'}
      >
        <View style={sheetStyles.form}>
          <TextField
            label="Nome"
            value={name}
            onChangeText={setName}
            placeholder="Ex.: Reserva de emergência, Viagem"
            maxLength={40}
          />
          {!provisioned ? (
            <MoneyField
              label="Meta (opcional)"
              hint="Quanto você quer juntar. Deixe zerado para guardar sem meta."
              cents={targetCents}
              onChangeCents={setTargetCents}
              concealed={concealed}
            />
          ) : null}
          <MoneyField
            label="Já guardado"
            hint={
              vault
                ? 'Ajuste manual (ex.: rendimentos). Não mexe no saldo das contas.'
                : 'Valor que já existe hoje. Não sai de nenhuma conta.'
            }
            cents={savedCents}
            onChangeCents={setSavedCents}
            concealed={concealed}
          />
          <AccountChips
            label="Conta vinculada"
            hint="Conta sugerida ao guardar e ao resgatar."
            accounts={activeAccounts}
            value={accountId}
            onChange={setAccountId}
            allowNone
          />
          {!provisioned ? (
            <MoneyField
              label="Guardar todo mês (opcional)"
              hint="No dia, o app lembra e deixa o Guardar preenchido. Nada sai da conta sem você confirmar."
              cents={autoCents}
              onChangeCents={setAutoCents}
              concealed={concealed}
            />
          ) : null}
          {autoCents > 0 || provisioned ? (
            <TextField
              label="Dia do mês"
              hint={
                provisioned
                  ? 'Dia do lembrete. O app calcula o valor do mês pela conta anual.'
                  : 'Em meses mais curtos, vale o último dia.'
              }
              value={autoDay}
              onChangeText={(t) => setAutoDay(t.replace(/\D/g, '').slice(0, 2))}
              keyboardType="number-pad"
              maxLength={2}
            />
          ) : null}
          <TextField
            label="Rendimento (opcional)"
            value={yieldLabel}
            onChangeText={setYieldLabel}
            placeholder="Ex.: 100% do CDI"
            maxLength={30}
          />
          {!provisioned ? (
            <Card variant="default" padding="none">
              <FieldRow
                label="Data alvo (opcional)"
                value={targetDate ? formatDateOnlyBR(targetDate) : undefined}
                placeholder="Sem data"
                icon="calendar-outline"
                color={colors.secondary}
                onPress={() => setDatePickerVisible(true)}
                trailing={
                  targetDate ? (
                    <Button label="Limpar" variant="ghost" size="sm" onPress={() => setTargetDate(undefined)} />
                  ) : undefined
                }
              />
            </Card>
          ) : null}
          <ColorSwatches value={color} onChange={setColor} />
          <Button
            label={vault ? 'Salvar alterações' : 'Criar caixinha'}
            icon="checkmark"
            size="lg"
            fullWidth
            loading={saving}
            onPress={() => void handleSave()}
          />
        </View>
      </ModalSheet>
      <DateTimePickerModal
        dateOnly
        visible={datePickerVisible}
        initialDateTime={targetDate ? `${targetDate}T12:00` : undefined}
        onClose={() => setDatePickerVisible(false)}
        onConfirm={(value) => {
          setTargetDate(value.slice(0, 10));
          setDatePickerVisible(false);
        }}
      />
    </>
  );
};
