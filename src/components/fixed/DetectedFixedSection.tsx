import React, { useEffect, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { StyleSheet, Text, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { useFixedInsights } from '../../hooks/useCommitments';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { fromCents } from '../../utils/currencyMath';
import { Button, Card, MoneyText } from '../ui';

const MAX_CANDIDATES = 5;

/**
 * Fixas detectadas no histórico (1 toque para virar fixa) e fixas que ficaram
 * mais caras no último lançamento. Some quando não há nada a sugerir.
 */
export const DetectedFixedSection: React.FC = () => {
  const { fixedExpenses, addFixedExpense, updateFixedExpense, isPrivacyMode } = useFinancial();
  const { candidates, increases } = useFixedInsights();
  // Confirmação do último "Virar fixa": o item some da lista, então avisa aqui
  const [lastPromoted, setLastPromoted] = useState<string | null>(null);
  useEffect(() => {
    if (!lastPromoted) return;
    const t = setTimeout(() => setLastPromoted(null), 4000);
    return () => clearTimeout(t);
  }, [lastPromoted]);

  if (candidates.length === 0 && increases.length === 0 && !lastPromoted) return null;

  const startDate = new Date();
  const startMonth = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}`;

  return (
    <View style={styles.wrap}>
      {increases.map((inc) => {
        const fe = fixedExpenses.find((f) => f.id === inc.fixedExpenseId);
        if (!fe) return null;
        return (
          <Card key={inc.fixedExpenseId} variant="default" style={styles.card}>
            <Text style={styles.overline}>Ficou mais cara</Text>
            <Text style={styles.title}>{inc.title}</Text>
            <Text style={styles.caption}>
              Cadastrada por <MoneyText value={fromCents(inc.previousCents)} privacy={isPrivacyMode} style={styles.caption} />
              {', o último lançamento veio '}
              <MoneyText value={fromCents(inc.currentCents)} privacy={isPrivacyMode} style={[styles.caption, styles.up]} />.
            </Text>
            <Button
              label="Atualizar valor"
              size="sm"
              variant="secondary"
              onPress={() => updateFixedExpense({ ...fe, amount: fromCents(inc.currentCents) })}
            />
          </Card>
        );
      })}

      {lastPromoted ? (
        <Text style={styles.success} accessibilityLiveRegion="polite">
          {`${lastPromoted} virou fixa.`}
        </Text>
      ) : null}

      {candidates.length > 0 ? (
        <Card variant="default" style={styles.card}>
          <Text style={styles.overline}>Fixas detectadas</Text>
          <Text style={styles.caption}>Gastos que se repetem todo mês e ainda não estão nas fixas.</Text>
          {candidates.slice(0, MAX_CANDIDATES).map((c) => (
            <View key={c.key} style={styles.row}>
              <View style={styles.flex}>
                <Text style={styles.title} numberOfLines={1}>{c.title}</Text>
                <Text style={styles.caption}>
                  <MoneyText value={fromCents(c.amountCents)} privacy={isPrivacyMode} style={styles.caption} />
                  {` · dia ${c.dueDay} · em ${c.months} dos últimos 4 meses`}
                </Text>
              </View>
              <Button
                label="Virar fixa"
                size="sm"
                onPress={async () => {
                  await addFixedExpense({
                    title: c.title,
                    amount: fromCents(c.amountCents),
                    categoryId: c.sample.categoryId,
                    categoryName: c.sample.categoryName,
                    categoryIcon: c.sample.categoryIcon,
                    categoryColor: c.sample.categoryColor,
                    subcategory: c.sample.subcategory,
                    paymentMethodId: c.sample.paymentMethodId,
                    paymentMethodName: c.sample.paymentMethodName,
                    recurrence: 'mensal',
                    dueDay: c.dueDay,
                    durationMode: 'indeterminada',
                    startDate: startMonth,
                    active: true,
                  });
                  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  setLastPromoted(c.title);
                }}
              />
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: spacing[4], marginBottom: spacing[6] },
  card: { gap: spacing[2] },
  flex: { flex: 1, gap: spacing[1] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[4], paddingTop: spacing[4] },
  overline: { ...typography.text.overline, color: colors.textMuted },
  title: { ...typography.text.bodyStrong, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
  up: { color: colors.expense },
  success: { ...typography.text.bodyStrong, color: colors.income },
});
