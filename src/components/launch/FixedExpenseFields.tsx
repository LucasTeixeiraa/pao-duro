import React from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { LaunchForm } from '../../hooks/useLaunchForm';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatDateOnlyBR, getTodayDateString } from '../../utils/formatters';
import { Button, Card, Chip } from '../ui';
import { RecurrencePicker } from './RecurrencePicker';
const DURATIONS = [3, 6, 12, 24, 36];

interface FixedExpenseFieldsProps {
  form: LaunchForm;
  onManage: () => void;
}

/** Vencimento, recorrência e duração de uma despesa fixa. */
export const FixedExpenseFields: React.FC<FixedExpenseFieldsProps> = ({ form, onManage }) => (
  <Card variant="default" style={styles.card}>
    <View style={styles.headerRow}>
      <View style={styles.headerTexts}>
        <Text style={styles.title}>Despesa fixa</Text>
        <Text style={styles.hint}>
          {form.fixedLaunchNow
            ? 'Cadastra e lança a cobrança que você já pagou.'
            : 'Só cadastra. Ela entra nas próximas contas.'}
        </Text>
      </View>
      <Button label="Gerenciar" variant="ghost" size="sm" icon="list-outline" onPress={onManage} />
    </View>

    <View style={styles.dueRow}>
      <Text style={styles.label}>Dia do vencimento</Text>
      <TextInput
        style={styles.dueInput}
        value={form.dueDayInput}
        onChangeText={(text) => form.setDueDayInput(text.replace(/\D/g, '').slice(0, 2))}
        keyboardType="number-pad"
        maxLength={2}
        placeholder="10"
        placeholderTextColor={colors.textMuted}
        selectTextOnFocus
        accessibilityLabel="Dia do vencimento, de 1 a 31"
      />
    </View>

    <View>
      <Text style={styles.label}>Repete</Text>
      <RecurrencePicker
        value={{ recurrence: form.recurrence, customIntervalMonths: form.customIntervalMonths }}
        onChange={(v) => {
          form.setRecurrence(v.recurrence);
          form.setCustomIntervalMonths(v.customIntervalMonths);
        }}
      />
    </View>

    <View>
      <Text style={styles.label}>Duração</Text>
      <View style={styles.chips}>
        <Chip
          label="Até eu encerrar"
          color={colors.warning}
          selected={form.durationMode === 'indeterminada'}
          onPress={() => form.setDurationMode('indeterminada')}
        />
        {DURATIONS.map((months) => (
          <Chip
            key={months}
            label={`${months} meses`}
            color={colors.warning}
            selected={form.durationMode === 'meses' && form.durationMonths === months}
            onPress={() => {
              form.setDurationMode('meses');
              form.setDurationMonths(months);
            }}
          />
        ))}
      </View>
    </View>

    <View style={styles.dueRow}>
      <View style={styles.headerTexts}>
        <Text style={styles.switchLabel}>Já paguei: lançar também</Text>
        {form.fixedLaunchNow ? (
          <Text style={styles.hint}>
            {`Com a data de ${form.dateTime.startsWith(getTodayDateString()) ? 'hoje' : formatDateOnlyBR(form.dateTime)}. Para mudar, use Data e hora, abaixo.`}
          </Text>
        ) : null}
      </View>
      <Switch
        value={form.fixedLaunchNow}
        onValueChange={form.setFixedLaunchNow}
        trackColor={{ false: colors.border, true: colors.primaryDark }}
        thumbColor={form.fixedLaunchNow ? colors.primaryLight : colors.textMuted}
        accessibilityLabel="Já paguei: lançar também"
      />
    </View>
  </Card>
);

const styles = StyleSheet.create({
  card: {
    gap: spacing[7],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  headerTexts: {
    flex: 1,
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  hint: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  label: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  switchLabel: {
    ...typography.text.body,
    color: colors.textPrimary,
  },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[6],
  },
  dueInput: {
    minWidth: 64,
    minHeight: layout.touchTarget,
    textAlign: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
    color: colors.textPrimary,
    ...typography.monetary.body,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
    marginTop: spacing[4],
  },
});
