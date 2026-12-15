import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CASH_FLOW_DAYS, CashFlowData } from '../../hooks/useCashFlowProjection';
import { colors, withAlpha } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatDayMonth } from '../../utils/billing';
import { fromCents } from '../../utils/currencyMath';
import { Card, CardDivider, MoneyText } from '../ui';

interface CashFlowCardProps {
  data: CashFlowData;
  isPrivacyMode: boolean;
}

const CHART_HEIGHT = 56;
const MAX_EVENTS = 8;

/**
 * Fluxo de caixa dos próximos 60 dias: o dia em que o dinheiro fica mais apertado
 * e um gráfico do saldo dia a dia. Toque para ver as entradas e saídas previstas.
 */
export const CashFlowCard: React.FC<CashFlowCardProps> = ({ data, isPrivacyMode }) => {
  const [expanded, setExpanded] = useState(false);
  const negative = data.firstNegativeDate !== null;
  const tint = negative ? colors.expense : colors.income;
  const headline = negative
    ? `Fica no vermelho em ${formatDayMonth(data.firstNegativeDate!)}`
    : `Dia mais apertado: ${formatDayMonth(data.lowest.date)}`;

  // Escala do gráfico: do menor ao maior saldo, sempre incluindo o zero
  const values = data.points.map((p) => p.balanceCents);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const range = max - min || 1;
  const zeroY = ((max - 0) / range) * CHART_HEIGHT;

  return (
    <Card variant="default">
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`Próximos ${CASH_FLOW_DAYS} dias: ${headline}. Toque para ${expanded ? 'esconder' : 'ver'} as entradas e saídas previstas.`}
      >
        <View style={styles.header}>
          <View style={[styles.icon, { backgroundColor: withAlpha(tint, 0.16) }]}>
            <Ionicons name="pulse" size={layout.iconMd} color={tint} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.overline}>Próximos {CASH_FLOW_DAYS} dias</Text>
            <Text style={[styles.headline, { color: tint }]} numberOfLines={2}>
              {headline}
            </Text>
          </View>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={layout.iconSm} color={colors.textMuted} />
        </View>

        <View style={styles.metrics}>
          <View style={styles.metric}>
            <Text style={styles.caption}>Saldo nesse dia</Text>
            <MoneyText
              value={fromCents(data.lowest.balanceCents)}
              privacy={isPrivacyMode}
              style={[styles.value, { color: data.lowest.balanceCents < 0 ? colors.expense : colors.textPrimary }]}
            />
          </View>
          <View style={styles.metric}>
            <Text style={styles.caption}>Em {formatDayMonth(data.points[data.points.length - 1].date)}</Text>
            <MoneyText
              value={fromCents(data.points[data.points.length - 1].balanceCents)}
              privacy={isPrivacyMode}
              style={styles.value}
            />
          </View>
        </View>

        <View style={styles.chart} importantForAccessibility="no-hide-descendants">
          <View style={[styles.zeroLine, { top: zeroY }]} />
          {data.points.map((p) => {
            const h = Math.max(2, (Math.abs(p.balanceCents) / range) * CHART_HEIGHT);
            const below = p.balanceCents < 0;
            return (
              <View
                key={p.date}
                style={[
                  styles.bar,
                  below ? { top: zeroY, height: h } : { top: zeroY - h, height: h },
                  { backgroundColor: below ? colors.expense : withAlpha(colors.income, 0.6) },
                  p.date === data.lowest.date && { backgroundColor: tint },
                ]}
              />
            );
          })}
        </View>
      </TouchableOpacity>

      {expanded ? (
        <View>
          <CardDivider style={styles.divider} />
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
            Parte do saldo de hoje nas contas (sem investimentos) e soma fixas a pagar, faturas e receitas que se
            repetem todo mês. Gastos do dia a dia não entram.
          </Text>
        </View>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing[6] },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  overline: { ...typography.text.overline, color: colors.textMuted },
  headline: { ...typography.text.cardTitle, marginTop: spacing[1] },
  metrics: { flexDirection: 'row', gap: spacing[6], marginTop: spacing[6], marginBottom: spacing[4] },
  metric: { flex: 1, gap: spacing[1] },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  value: { ...typography.monetary.subtitle, color: colors.textPrimary },
  chart: { height: CHART_HEIGHT, flexDirection: 'row', gap: 1 },
  bar: { flex: 1, position: 'relative', borderRadius: 1 },
  zeroLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.border },
  divider: { marginVertical: spacing[5] },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing[4], paddingVertical: spacing[2] },
  date: { ...typography.text.caption, color: colors.textMuted, fontVariant: ['tabular-nums'], width: 44 },
  lineValue: { ...typography.monetary.caption },
  note: { ...typography.text.caption, color: colors.textMuted, marginTop: spacing[4] },
});
