import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { CoupleGoalInput } from '../../hooks/useCoupleGoals';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { CoupleGoal } from '../../types';
import { fromCents, toCents } from '../../utils/currencyMath';
import { useFinancial } from '../../context/FinancialContext';
import { formatCentsToBRL, formatCurrency, maskValue } from '../../utils/formatters';
import { Button, ColorSwatches, ModalSheet, MoneyField, SegmentedControl, TextField } from '../ui';
import { errorMessage, sheetStyles } from '../wallet/sheetStyles';

/** "MM/AAAA" → "AAAA-MM-01" (undefined se vazio; null se inválido). */
function parseDeadline(text: string): string | undefined | null {
  const clean = text.trim();
  if (!clean) return undefined;
  const match = /^(\d{1,2})\/(\d{4})$/.exec(clean);
  if (!match) return null;
  const month = Number(match[1]);
  if (month < 1 || month > 12) return null;
  return `${match[2]}-${String(month).padStart(2, '0')}-01`;
}

const formatDeadline = (date?: string) => (date ? `${date.slice(5, 7)}/${date.slice(0, 4)}` : '');

// ─── Criar / editar ──────────────────────────────────────────────────────────

interface CoupleGoalFormSheetProps {
  visible: boolean;
  /** Meta em edição; null cria uma nova */
  goal: CoupleGoal | null;
  onClose: () => void;
  onSave: (input: CoupleGoalInput) => Promise<void>;
  onRequestDelete?: (goal: CoupleGoal) => void;
}

export const CoupleGoalFormSheet: React.FC<CoupleGoalFormSheetProps> = ({
  visible,
  goal,
  onClose,
  onSave,
  onRequestDelete,
}) => {
  const { isPrivacyMode } = useFinancial();
  const [name, setName] = useState(goal?.name ?? '');
  const [cents, setCents] = useState(toCents(goal?.targetAmount ?? 0));
  const [deadline, setDeadline] = useState(formatDeadline(goal?.targetDate));
  const [color, setColor] = useState(goal?.color ?? colors.couple);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const targetDate = parseDeadline(deadline);
    if (targetDate === null) {
      Alert.alert('Prazo inválido', 'Use mês e ano, por exemplo 12/2027, ou deixe em branco.');
      return;
    }
    setSaving(true);
    try {
      await onSave({ name, targetAmount: fromCents(cents), targetDate, color });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível salvar a meta', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={goal ? 'Editar meta do casal' : 'Nova meta do casal'}
      subtitle="Cada um aporta conforme a proporção das rendas"
      scrollable
    >
      <View style={sheetStyles.form}>
        <TextField label="Nome" value={name} onChangeText={setName} placeholder="Ex.: Viagem, Reserva da casa" maxLength={40} />
        <MoneyField
          label="Valor alvo"
          cents={cents}
          onChangeCents={setCents}
          concealed={isPrivacyMode && !!goal}
        />
        <TextField
          label="Prazo (opcional)"
          hint="Mês e ano. Com prazo, mostramos quanto cada um precisa guardar por mês."
          value={deadline}
          onChangeText={setDeadline}
          placeholder="MM/AAAA"
          keyboardType="numbers-and-punctuation"
          maxLength={7}
        />
        <ColorSwatches value={color} onChange={setColor} />
        <Button
          label={goal ? 'Salvar alterações' : 'Criar meta'}
          icon="checkmark"
          size="lg"
          fullWidth
          loading={saving}
          disabled={!name.trim() || cents <= 0}
          onPress={() => void handleSave()}
        />
        {goal && onRequestDelete ? (
          <Button label="Excluir meta" variant="ghostDanger" icon="trash-outline" fullWidth onPress={() => onRequestDelete(goal)} />
        ) : null}
      </View>
    </ModalSheet>
  );
};

// ─── Aportar / retirar ───────────────────────────────────────────────────────

interface CoupleGoalContributionSheetProps {
  visible: boolean;
  goal: CoupleGoal | null;
  /** Parcela mensal sugerida da minha parte (0 = sem prazo, campo começa vazio) */
  suggested: number;
  onClose: () => void;
  onContribute: (amount: number) => Promise<void>;
}

const MODES = [
  { key: 'in', label: 'Aportar', icon: 'add-circle-outline' },
  { key: 'out', label: 'Retirar', icon: 'remove-circle-outline' },
] as const;

export const CoupleGoalContributionSheet: React.FC<CoupleGoalContributionSheetProps> = ({
  visible,
  goal,
  suggested,
  onClose,
  onContribute,
}) => {
  const { isPrivacyMode } = useFinancial();
  const money = (value: number) => maskValue(formatCurrency(value), isPrivacyMode);
  const [mode, setModeState] = useState<'in' | 'out'>('in');
  // Com o modo privacidade, o campo não revela a parcela sugerida: começa vazio
  const suggestedCents = isPrivacyMode ? 0 : toCents(suggested);
  const [cents, setCents] = useState(suggestedCents);
  const myContributed = goal?.myContributed ?? 0;
  // Retirada começa vazia; voltar a "Aportar" sugere de novo a parcela do mês
  const setMode = (next: 'in' | 'out') => {
    setModeState(next);
    setCents(next === 'in' ? suggestedCents : 0);
  };
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onContribute(fromCents(mode === 'in' ? cents : -cents));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível registrar', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet visible={visible} onClose={onClose} title={goal?.name ?? 'Meta'} subtitle="Seu aporte nesta meta">
      <View style={sheetStyles.form}>
        <SegmentedControl options={MODES} value={mode} onChange={setMode} accessibilityLabel="Aportar ou retirar" />
        <MoneyField
          label={mode === 'in' ? 'Quanto você separou' : 'Quanto você tirou'}
          hint={
            mode === 'in' && suggested > 0
              ? `Sugestão: ${money(suggested)} por mês da sua parte.`
              : `Você já aportou ${money(myContributed)}${mode === 'out' ? ' (máximo para retirar)' : ''}.`
          }
          cents={cents}
          onChangeCents={setCents}
          autoFocus
        />
        <Text style={styles.note}>
          O aporte não mexe no saldo das contas: ele registra quanto você já separou para a meta.
          Para guardar o dinheiro de fato, use uma caixinha em Carteira.
        </Text>
        <Button
          label={`${mode === 'in' ? 'Aportar' : 'Retirar'}${
            cents > 0 ? ` · ${maskValue(formatCentsToBRL(cents), isPrivacyMode)}` : ''
          }`}
          icon="checkmark"
          size="lg"
          fullWidth
          loading={saving}
          disabled={cents <= 0 || (mode === 'out' && cents > toCents(myContributed))}
          onPress={() => void handleSave()}
        />
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  note: {
    ...typography.text.caption,
    color: colors.textMuted,
    marginTop: -spacing[2],
  },
});
