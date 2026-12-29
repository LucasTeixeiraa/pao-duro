import React, { useMemo, useState } from 'react';
import { GestureResponderEvent, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import Ionicons from '@expo/vector-icons/Ionicons';
import { getMonthPace } from '../../domain/analysis/monthPace';
import { AnalysisSource } from '../../hooks/useAnalysis';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { fromCents } from '../../utils/currencyMath';
import { getTodayDateString } from '../../utils/formatters';
import { Card, EmptyState, MoneyText } from '../ui';
import { analysisStyles as styles, chartAccent } from './analysisStyles';

const HEIGHT = 128;
/** Folga para a linha e o ponto não encostarem na borda */
const INSET = 7;

/** Ritmo do mês: gasto acumulado dia a dia contra um mês típico. Toque no gráfico para ver um dia. */
export const MonthPaceCard: React.FC<{ source: AnalysisSource }> = ({ source }) => {
  const { txs, monthKey } = source;
  const today = getTodayDateString();
  const pace = useMemo(() => getMonthPace(txs, monthKey, today), [txs, monthKey, today]);
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);

  const lastDay = pace.current.length;
  const hasData = lastDay > 0 && (pace.current[lastDay - 1] > 0 || pace.typical.length > 0);
  if (!hasData) {
    return (
      <Card variant="default">
        <EmptyState
          compact
          icon="trending-up-outline"
          title="Sem gastos neste mês"
          description="O ritmo do mês aparece aqui assim que você lançar."
        />
      </Card>
    );
  }

  const days = Math.max(pace.typical.length, lastDay);
  const day = Math.min(picked ?? lastDay, days);
  const max = Math.max(1, ...pace.current, ...pace.typical);
  const x = (d: number) => INSET + ((d - 1) / Math.max(1, days - 1)) * (width - INSET * 2);
  const y = (cents: number) => INSET + (1 - cents / max) * (HEIGHT - INSET * 2);
  const points = (values: number[]) => values.map((v, i) => `${x(i + 1)},${y(v)}`).join(' ');
  const pick = (e: GestureResponderEvent) => {
    const ratio = (e.nativeEvent.locationX - INSET) / Math.max(1, width - INSET * 2);
    setPicked(Math.min(days, Math.max(1, Math.round(ratio * (days - 1)) + 1)));
  };

  const diff = pace.diffCents;
  const over = diff !== null && diff > 0;
  const currentAtDay = day <= lastDay ? pace.current[day - 1] : null;
  const typicalAtDay = pace.typical[day - 1];

  return (
    <Card variant="default" style={styles.card}>
      <View>
        <Text style={styles.title}>Ritmo do mês</Text>
        {diff !== null ? (
          <View style={local.status}>
            <Ionicons
              name={over ? 'arrow-up' : 'arrow-down'}
              size={layout.iconMd}
              color={over ? colors.warning : colors.income}
            />
            <MoneyText value={fromCents(Math.abs(diff))} style={styles.headline} />
          </View>
        ) : null}
        <Text style={styles.caption}>
          {diff === null
            ? 'Com um mês encerrado, o app compara o ritmo deste com o seu mês típico.'
            : `${over ? 'acima' : 'abaixo'} do que você costuma gastar até o dia ${lastDay}.`}
        </Text>
      </View>

      <View style={local.legend}>
        <View style={[local.key, { backgroundColor: chartAccent }]} />
        <Text style={styles.caption}>
          Dia {day}: {currentAtDay === null ? 'ainda não chegou' : <MoneyText value={fromCents(currentAtDay)} />}
        </Text>
        {typicalAtDay !== undefined ? (
          <>
            <View style={[local.key, { backgroundColor: colors.textMuted }]} />
            <Text style={styles.caption}>
              Típico: <MoneyText value={fromCents(typicalAtDay)} />
            </Text>
          </>
        ) : null}
      </View>

      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={local.plot}
        onStartShouldSetResponder={() => true}
        onResponderGrant={pick}
        onResponderMove={pick}
        accessible
        accessibilityLabel="Gráfico do gasto acumulado no mês"
      >
        {width > 0 ? (
          <Svg width={width} height={HEIGHT} pointerEvents="none">
            <Line x1={0} x2={width} y1={HEIGHT - INSET} y2={HEIGHT - INSET} stroke={colors.border} strokeWidth={1} />
            <Line x1={x(day)} x2={x(day)} y1={0} y2={HEIGHT - INSET} stroke={colors.borderLight} strokeWidth={1} />
            {pace.typical.length > 0 ? (
              <Polyline points={points(pace.typical)} fill="none" stroke={colors.textMuted} strokeWidth={2} strokeLinejoin="round" />
            ) : null}
            <Polyline points={points(pace.current)} fill="none" stroke={chartAccent} strokeWidth={2.5} strokeLinejoin="round" />
            {currentAtDay !== null ? (
              <Circle cx={x(day)} cy={y(currentAtDay)} r={5} fill={chartAccent} stroke={colors.surface} strokeWidth={2} />
            ) : null}
          </Svg>
        ) : null}
      </View>
      <View style={local.axis}>
        <Text style={styles.muted}>dia 1</Text>
        <Text style={styles.muted}>dia {days}</Text>
      </View>
    </Card>
  );
};

const local = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing[4] },
  key: { width: 14, height: 3, borderRadius: radius.full },
  plot: { height: HEIGHT },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
});
