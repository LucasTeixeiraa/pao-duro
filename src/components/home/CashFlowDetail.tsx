import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CashFlowData } from '../../hooks/useCashFlowProjection';
import { colors, withAlpha } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatDayMonth } from '../../utils/billing';
import { fromCents } from '../../utils/currencyMath';
import { MoneyText } from '../ui';

interface CashFlowDetailProps {
  data: CashFlowData;
  isPrivacyMode: boolean;
}

const CHART_HEIGHT = 56;
const MAX_EVENTS = 8;

/** Saldo das contas dia a dia nos próximos 60 dias, com as entradas e saídas previstas. */
export const CashFlowDetail: React.FC<CashFlowDetailProps> = ({ data, isPrivacyMode }) => {
  // Escala do gráfico: do menor ao maior saldo, sempre incluindo o zero
  const values = data.points.map((p) => p.balanceCents);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const range = max - min || 1;
  const zeroY = (max / range) * CHART_HEIGHT;

  return (
    <View>
      <View style={styles.chart} importantForAccessibility="no-hide-descendants">
        <View style={[styles.zeroLine, { top: zeroY }]} />
        {data.points.map((p) => {
          const h = Math.max(2, (Math.abs(p.balanceCents) / range) * CHART_HEIGHT);
          const below = p.balanceCents < 0;
          const color = below ? colors.expense : colors.income;
          return (
            <View
              key={p.date}
              style={[
                styles.bar,
                below ? { top: zeroY, height: h } : { top: zeroY - h, height: h },
                { backgroundColor: p.date === data.lowest.date ? color : withAlpha(color, 0.5) },
              ]}
            />
          );
        })}
      </View>
      <View style={styles.axis}>
        <Text style={styles.note}>hoje</Text>
        <Text style={styles.note}>{formatDayMonth(data.points[data.points.length - 1].date)}</Text>
      </View>
      {data.events.length === 0 ? (
        <Text style={styles.caption}>Nenhuma conta, fatura ou receita prevista no período.</Text>
      ) : (
        data.events.slice(0, MAX_EVENTS).map((e) => (
          <View key={`${e.date}-${e.title}`} style={styles.line}>
            <Text style={styles.date}>{formatDayMonth(e.date)}</Text>
            <Text style={[styles.caption, styles.flex]} numberOfLines={1}>
              {e.title}
            </Text>
            <MoneyText
              value={fromCents(e.cents)}
              signed
              privacy={isPrivacyMode}
              style={[styles.lineValue, { color: e.cents >= 0 ? colors.income : colors.textPrimary }]}
            />
          </View>
        ))
      )}
      {data.events.length > MAX_EVENTS ? (
        <Text style={styles.note}>E mais {data.events.length - MAX_EVENTS} no período.</Text>
      ) : null}
      <Text style={styles.note}>
        Parte do saldo de hoje nas contas (sem investimentos) e soma fixas a pagar, faturas e receitas que se repetem todo
        mês. Gastos do dia a dia não entram.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  chart: { height: CHART_HEIGHT, flexDirection: 'row', gap: 1 },
  bar: { flex: 1, position: 'relative', borderRadius: 1 },
  zeroLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.border },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing[4], paddingVertical: spacing[2] },
  date: { ...typography.text.caption, color: colors.textMuted, fontVariant: ['tabular-nums'], width: 44 },
  lineValue: { ...typography.monetary.caption },
  note: { ...typography.text.caption, color: colors.textMuted, marginTop: spacing[3] },
});
