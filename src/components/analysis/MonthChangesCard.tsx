import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { compareMonth } from '../../domain/analysis/monthComparison';
import { AnalysisSource } from '../../hooks/useAnalysis';
import { colors } from '../../theme/colors';
import { fromCents } from '../../utils/currencyMath';
import { getTodayDateString } from '../../utils/formatters';
import { Button, Card, EmptyState, MoneyText } from '../ui';
import { analysisStyles as styles } from './analysisStyles';
import { CategoryBubble } from './CategoryBubble';

const MAX_ROWS = 6;

/** O que mudou: cada categoria contra a média dos meses anteriores e o mesmo mês do ano passado. */
export const MonthChangesCard: React.FC<{ source: AnalysisSource }> = ({ source }) => {
  const { txs, monthKey } = source;
  const today = getTodayDateString();
  const result = useMemo(() => compareMonth(txs, monthKey, today), [txs, monthKey, today]);
  const [showAll, setShowAll] = useState(false);

  if (!result.hasHistory || result.rows.length === 0) {
    return (
      <Card variant="default">
        <EmptyState
          compact
          icon="git-compare-outline"
          title="Ainda não dá para comparar"
          description="A partir do segundo mês com lançamentos, o app mostra aqui o que mudou."
        />
      </Card>
    );
  }

  const rows = showAll ? result.rows : result.rows.slice(0, MAX_ROWS);
  const until = result.cutoffDay ? ` até o dia ${result.cutoffDay}` : '';
  return (
    <Card variant="default" style={styles.card}>
      <View>
        <Text style={styles.title}>O que mudou</Text>
        <Text style={styles.caption}>
          Contra a média dos {result.historyMonths} meses anteriores{until}
          {result.total.lastYearCents !== null ? ' e o mesmo mês do ano passado' : ''}.
        </Text>
      </View>
      <View>
        {rows.map((row) => (
          <View key={row.categoryId} style={styles.row}>
            <CategoryBubble icon={row.icon} color={row.color} />
            <View style={styles.flex}>
              <Text style={styles.title} numberOfLines={1}>
                {row.categoryName}
              </Text>
              <Text style={styles.caption} numberOfLines={1}>
                média <MoneyText value={fromCents(row.averageCents)} />
                {row.lastYearCents !== null ? (
                  <>
                    {' '}· há um ano <MoneyText value={fromCents(row.lastYearCents)} />
                  </>
                ) : null}
              </Text>
            </View>
            <View style={styles.right}>
              <MoneyText value={fromCents(row.currentCents)} style={styles.rowValue} />
              <MoneyText
                value={fromCents(row.diffCents)}
                signed
                style={[styles.caption, { color: row.diffCents > 0 ? colors.warning : colors.income }]}
              />
            </View>
          </View>
        ))}
      </View>
      {result.rows.length > MAX_ROWS ? (
        <Button
          label={showAll ? 'Mostrar menos' : `Ver todas (${result.rows.length})`}
          variant="ghost"
          size="sm"
          fullWidth
          onPress={() => setShowAll((v) => !v)}
        />
      ) : null}
    </Card>
  );
};
