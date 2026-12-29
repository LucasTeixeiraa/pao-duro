import React, { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { spacing } from '../../theme/spacing';
import { FixedExpense } from '../../types';
import { addDaysToDateString, formatDateOnlyBR } from '../../utils/formatters';
import { getOccurrenceWindow } from '../../utils/recurrence';
import { DateTimePickerModal } from '../DateTimePickerModal';
import { Chip, Field } from '../ui';

interface PaidOnFieldProps {
  fixedExpense: FixedExpense;
  dueDate: string;
  today: string;
  value: string;
  onChange: (date: string) => void;
}

/** "Pago em": hoje, ontem, no vencimento ou outra data que ainda conte como esta cobrança. */
export const PaidOnField: React.FC<PaidOnFieldProps> = ({ fixedExpense, dueDate, today, value, onChange }) => {
  const [picking, setPicking] = useState(false);
  const { from, to } = getOccurrenceWindow(fixedExpense, dueDate);
  const inWindow = (date: string) => date >= from && date <= to;
  const yesterday = addDaysToDateString(today, -1);
  const options = [
    { date: today, label: 'Hoje' },
    { date: yesterday, label: 'Ontem' },
    { date: dueDate, label: 'No vencimento' },
  ].filter((o, index, all) => inWindow(o.date) && all.findIndex((x) => x.date === o.date) === index);
  const isOther = !options.some((o) => o.date === value);

  const pick = (dateTime: string) => {
    setPicking(false);
    const date = dateTime.slice(0, 10);
    if (inWindow(date)) {
      onChange(date);
      return;
    }
    Alert.alert(
      'Data de outra cobrança',
      `Para contar como a que vence em ${formatDateOnlyBR(dueDate)}, escolha entre ${formatDateOnlyBR(from)} e ${formatDateOnlyBR(to)}.`
    );
  };

  return (
    <Field
      label="Pago em"
      hint={inWindow(today) ? undefined : 'Hoje contaria como outra cobrança desta conta. Por isso ela sai com a data do vencimento.'}
    >
      <View style={styles.chips}>
        {options.map((o) => (
          <Chip key={o.date} label={o.label} selected={value === o.date} onPress={() => onChange(o.date)} />
        ))}
        <Chip label={isOther ? formatDateOnlyBR(value) : 'Outra data'} selected={isOther} onPress={() => setPicking(true)} />
      </View>
      <DateTimePickerModal
        dateOnly
        visible={picking}
        initialDateTime={`${value}T12:00`}
        onClose={() => setPicking(false)}
        onConfirm={pick}
      />
    </Field>
  );
};

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] },
});
