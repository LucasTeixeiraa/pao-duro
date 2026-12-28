import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { getHabits, SMALL_PURCHASE_CENTS } from '../../domain/analysis/habits';
import { AnalysisSource } from '../../hooks/useAnalysis';
import { fromCents } from '../../utils/currencyMath';
import { formatCurrency, getTodayDateString, maskValue } from '../../utils/formatters';
import { Card, EmptyState, MoneyText } from '../ui';
import { analysisStyles as styles } from './analysisStyles';
import { ColumnChart } from './ColumnChart';

const DAYS = 91;
const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** Dia da semana em que mais se gasta e quanto somam as compras pequenas, nos últimos 3 meses. */
export const HabitsCards: React.FC<{ source: AnalysisSource }> = ({ source }) => {
  const { isPrivacyMode } = useFinancial();
  const today = getTodayDateString();
  const habits = useMemo(() => getHabits(source.txs, today, DAYS), [source.txs, today]);
  const [picked, setPicked] = useState<number | null>(null);
  const top = habits.weekdays.indexOf(Math.max(...habits.weekdays));
  const day = picked ?? top;

  if (habits.weekdays.every((v) => v === 0)) {
    return (
      <Card variant="default">
        <EmptyState
          compact
          icon="calendar-outline"
          title="Sem gastos nos últimos 3 meses"
          description="Seus hábitos aparecem aqui conforme você lança."
        />
      </Card>
    );
  }

  return (
    <>
      <Card variant="default" style={styles.card}>
        <View>
          <Text style={styles.title}>Dia da semana</Text>
          <MoneyText value={fromCents(habits.weekdays[day])} style={styles.headline} />
          <Text style={styles.caption}>
            em média {day === 0 || day === 6 ? 'num' : 'numa'} {WEEKDAYS[day].toLowerCase()}
            {day === top ? ', o dia em que você mais gasta' : ''}. Últimos 3 meses, sem as fixas.
          </Text>
        </View>
        <ColumnChart
          columns={habits.weekdays.map((cents, i) => ({
            key: String(i),
            label: WEEKDAYS[i].slice(0, 3),
            value: cents,
            description: `${WEEKDAYS[i]}: ${maskValue(formatCurrency(fromCents(cents)), isPrivacyMode)} em média`,
          }))}
          selectedKey={String(day)}
          onSelect={(key) => setPicked(Number(key))}
        />
      </Card>
      {habits.small.count > 0 ? (
        <Card variant="default" style={styles.card}>
          <View>
            <Text style={styles.title}>Compras pequenas</Text>
            <MoneyText value={fromCents(Math.round(habits.small.totalCents / 3))} suffix="/mês" style={styles.headline} />
            <Text style={styles.caption}>
              em compras de até {formatCurrency(fromCents(SMALL_PURCHASE_CENTS))}: {habits.small.count} nos últimos 3
              meses, cerca de {Math.max(1, Math.round(habits.small.count / 13))} por semana.
            </Text>
          </View>
        </Card>
      ) : null}
    </>
  );
};
