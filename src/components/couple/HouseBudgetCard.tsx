import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { HouseBudgetLine, HouseBudgetStatus } from '../../domain/household';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatMonthLongBR } from '../../utils/formatters';
import { Button, Card, CardDivider, MoneyText, ProgressBar } from '../ui';

/** Verde até 80%, amarelo até 100% e vermelho depois: o mesmo critério dos tetos do mês. */
const barColor = (usedPct: number) =>
  usedPct >= 100 ? colors.expense : usedPct >= 80 ? colors.warning : colors.primary;

interface HouseBudgetCardProps {
  status: HouseBudgetStatus;
  monthKey: string;
  isPrivacyMode: boolean;
  /** Quantas categorias mostrar (padrão: todas) */
  maxCategories?: number;
  /** Início: o cartão inteiro abre a tela da casa */
  onPress?: () => void;
  /** Com orçamento: muda o teto geral. Sem: define o primeiro */
  onEditTotal?: () => void;
  onEditCategory?: (line: HouseBudgetLine) => void;
  onAddCategory?: () => void;
}

/** Quanto resta do que o casal combinou gastar no mês, no geral e por categoria. */
export const HouseBudgetCard: React.FC<HouseBudgetCardProps> = ({
  status,
  monthKey,
  isPrivacyMode,
  maxCategories,
  onPress,
  onEditTotal,
  onEditCategory,
  onAddCategory,
}) => {
  const { total, spent, perDay, daysLeft } = status;
  const over = total !== null && total.remaining < 0;
  const categories = maxCategories === undefined ? status.categories : status.categories.slice(0, maxCategories);
  const month = formatMonthLongBR(monthKey);

  return (
    <Card variant="highlight" accent={colors.couple} onPress={onPress}>
      <Text style={styles.overline}>Orçamento da casa</Text>
      {total ? (
        <>
          <Text style={[styles.headline, over && { color: colors.expense }]} numberOfLines={1} adjustsFontSizeToFit>
            {over ? 'Passou ' : 'Restam '}
            <MoneyText value={Math.abs(total.remaining)} privacy={isPrivacyMode} />
          </Text>
          <Text style={styles.caption}>
            <MoneyText value={spent} privacy={isPrivacyMode} /> de <MoneyText value={total.amount} privacy={isPrivacyMode} />
            {perDay !== null && daysLeft !== null && !over ? (
              <>
                {' · '}
                <MoneyText value={perDay} privacy={isPrivacyMode} /> por dia
                {daysLeft === 1 ? ' (último dia)' : ` por ${daysLeft} dias`}
              </>
            ) : null}
          </Text>
          <View style={styles.bar}>
            <ProgressBar
              progress={Math.min(100, total.usedPct)}
              color={barColor(total.usedPct)}
              trackColor={withAlpha(barColor(total.usedPct), 0.18)}
            />
          </View>
        </>
      ) : (
        <>
          <Text style={styles.headline} numberOfLines={1} adjustsFontSizeToFit>
            <MoneyText value={spent} privacy={isPrivacyMode} />
          </Text>
          <Text style={styles.caption}>
            gastos da casa em {month}. Combinem um valor para o mês e acompanhem quanto resta.
          </Text>
        </>
      )}

      {categories.length > 0 ? (
        <>
          <CardDivider style={styles.divider} />
          {categories.map((line) => (
            <TouchableOpacity
              key={line.key}
              style={styles.line}
              disabled={!onEditCategory}
              onPress={() => onEditCategory?.(line)}
              activeOpacity={0.7}
              accessibilityRole={onEditCategory ? 'button' : undefined}
              accessibilityHint={onEditCategory ? 'Toque para mudar o teto' : undefined}
            >
              <View style={styles.lineHeader}>
                <MaterialIcons
                  name={line.icon as React.ComponentProps<typeof MaterialIcons>['name']}
                  size={layout.iconSm}
                  color={line.color}
                />
                <Text style={styles.name} numberOfLines={1}>
                  {line.name}
                </Text>
                <Text style={[styles.caption, line.remaining < 0 && { color: colors.expense }]}>
                  {line.remaining < 0 ? 'passou ' : 'restam '}
                  <MoneyText value={Math.abs(line.remaining)} privacy={isPrivacyMode} />
                </Text>
              </View>
              <ProgressBar
                progress={Math.min(100, line.usedPct)}
                color={barColor(line.usedPct)}
                trackColor={withAlpha(barColor(line.usedPct), 0.18)}
                height={5}
              />
            </TouchableOpacity>
          ))}
        </>
      ) : null}

      {onEditTotal || onAddCategory ? (
        <View style={styles.actions}>
          {onEditTotal ? (
            <Button
              label={total ? 'Mudar o total' : 'Definir orçamento'}
              variant={total ? 'secondary' : 'primary'}
              size="sm"
              icon={total ? 'pencil' : 'add'}
              onPress={onEditTotal}
            />
          ) : null}
          {onAddCategory ? (
            <Button label="Por categoria" variant="ghost" size="sm" icon="add" onPress={onAddCategory} />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  overline: { ...typography.text.overline, color: colors.coupleLight },
  headline: { ...typography.monetary.title, color: colors.textPrimary, marginTop: spacing[2] },
  caption: { ...typography.text.caption, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  bar: { marginTop: spacing[5] },
  divider: { marginVertical: spacing[6] },
  line: { gap: spacing[3], paddingVertical: spacing[4], borderRadius: radius.sm },
  lineHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing[4] },
  name: { ...typography.text.body, color: colors.textPrimary, flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4], marginTop: spacing[6] },
});
