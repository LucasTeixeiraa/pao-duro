import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinancial } from '../../context/FinancialContext';
import { useCoupleGoals } from '../../hooks/useCoupleGoals';
import { useSheet } from '../../hooks/useSheet';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { CoupleGoal } from '../../types';
import { planCoupleGoal, PersonShare } from '../../utils/coupleGoals';
import { capitalizeFirst, formatPercentage } from '../../utils/formatters';
import { Button, Card, ConfirmActionModal, EmptyState, IconButton, MoneyText, ProgressBar, SectionHeader } from '../ui';
import { errorMessage } from '../wallet/sheetStyles';
import { CoupleGoalContributionSheet, CoupleGoalFormSheet } from './CoupleGoalSheets';

interface CoupleGoalsSectionProps {
  /** Rendas do mês (as mesmas do rateio) */
  myIncome: number;
  partnerIncome: number;
  partnerName: string;
  isPrivacyMode: boolean;
}

/**
 * Metas compartilhadas do casal: alvo, quanto cada um já aportou e quanto falta
 * de cada parte, dividida pela proporção das rendas (com uma renda só, toda de quem a tem).
 * Vão no arquivo cifrado do casal.
 */
export const CoupleGoalsSection: React.FC<CoupleGoalsSectionProps> = ({
  myIncome,
  partnerIncome,
  partnerName,
  isPrivacyMode,
}) => {
  const { isSingleIncome } = useFinancial();
  const { goals, createGoal, updateGoal, contribute, deleteGoal } = useCoupleGoals();
  const formSheet = useSheet<CoupleGoal>();
  const contributionSheet = useSheet<CoupleGoal>();
  const [toDelete, setToDelete] = useState<CoupleGoal | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteGoal(toDelete.id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setToDelete(null);
    } catch (err) {
      Alert.alert('Não foi possível excluir', errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const shareLine = (who: string, share: PersonShare) => (
    <View style={styles.shareRow}>
      <Text style={[styles.caption, styles.flex]} numberOfLines={1}>
        {who} · {formatPercentage(share.pct, 2)}
      </Text>
      <Text style={styles.shareValue}>
        <MoneyText value={share.contributed} privacy={isPrivacyMode} /> de{' '}
        <MoneyText value={share.share} privacy={isPrivacyMode} />
      </Text>
    </View>
  );

  const contributionGoal = contributionSheet.payload;
  // Sugestão = parcela mensal da minha parte (nunca o total que falta)
  const suggested = contributionGoal
    ? planCoupleGoal(contributionGoal, myIncome, partnerIncome).me.perMonth ?? 0
    : 0;

  return (
    <View>
      <SectionHeader title="Metas do casal" actionLabel="Nova meta" onAction={() => formSheet.open()} />
      {goals.length === 0 ? (
        <Card variant="default">
          <EmptyState
            compact
            icon="heart-outline"
            title="Nenhuma meta a dois"
            description={
              isSingleIncome
                ? 'Crie uma meta (viagem, reserva, casa) e acompanhem juntos quanto falta.'
                : 'Crie uma meta (viagem, reserva, casa) e veja quanto cada um precisa aportar pela proporção das rendas.'
            }
            actionLabel="Criar meta"
            onAction={() => formSheet.open()}
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {goals.map((goal) => {
            const plan = planCoupleGoal(goal, myIncome, partnerIncome);
            return (
              <Card key={goal.id} variant="default">
                <View style={styles.header}>
                  <View style={styles.flex}>
                    <Text style={styles.title} numberOfLines={1}>
                      {goal.name}
                    </Text>
                    <Text style={styles.caption}>
                      {plan.done ? 'Meta batida! ' : ''}
                      <MoneyText value={plan.saved} privacy={isPrivacyMode} /> de{' '}
                      <MoneyText value={goal.targetAmount} privacy={isPrivacyMode} />
                      {goal.targetDate ? ` · até ${goal.targetDate.slice(5, 7)}/${goal.targetDate.slice(0, 4)}` : ''}
                    </Text>
                  </View>
                  <IconButton
                    icon="pencil"
                    variant="ghost"
                    color={colors.textSecondary}
                    onPress={() => formSheet.open(goal)}
                    accessibilityLabel={`Editar a meta ${goal.name}`}
                  />
                </View>
                <ProgressBar progress={plan.progressPct} color={plan.done ? colors.income : goal.color} height={8} />
                <View style={styles.shares}>
                  {plan.me.pct > 0 || plan.me.contributed > 0 ? shareLine('Você', plan.me) : null}
                  {plan.partner.pct > 0 || plan.partner.contributed > 0 ? shareLine(capitalizeFirst(partnerName), plan.partner) : null}
                </View>
                {!plan.done && plan.me.remaining > 0 ? (
                  <Text style={styles.hint}>
                    Falta <MoneyText value={plan.me.remaining} privacy={isPrivacyMode} /> da sua parte
                    {plan.me.perMonth !== undefined ? (
                      <>
                        {' · '}
                        <MoneyText value={plan.me.perMonth} suffix="/mês" privacy={isPrivacyMode} />
                        {` por ${plan.monthsLeft} ${plan.monthsLeft === 1 ? 'mês' : 'meses'}`}
                      </>
                    ) : null}
                  </Text>
                ) : null}
                <Button
                  label="Registrar aporte"
                  variant="secondary"
                  icon="add-circle-outline"
                  size="sm"
                  fullWidth
                  onPress={() => contributionSheet.open(goal)}
                />
              </Card>
            );
          })}
          <Text style={styles.footnote}>
            {isSingleIncome ? '' : 'A divisão segue a proporção das rendas do mês. '}Seus aportes chegam para {partnerName} ao
            sincronizar.
          </Text>
        </View>
      )}

      <CoupleGoalFormSheet
        key={`cgoal-form-${formSheet.sheetKey}`}
        visible={formSheet.visible}
        goal={formSheet.payload}
        onClose={formSheet.close}
        onSave={(input) =>
          formSheet.payload ? updateGoal(formSheet.payload.id, input) : createGoal(input)
        }
        onRequestDelete={(goal) => {
          formSheet.close();
          setToDelete(goal);
        }}
      />
      <CoupleGoalContributionSheet
        key={`cgoal-contrib-${contributionSheet.sheetKey}`}
        visible={contributionSheet.visible}
        goal={contributionGoal}
        suggested={suggested}
        onClose={contributionSheet.close}
        onContribute={(amount) =>
          contributionGoal ? contribute(contributionGoal.id, amount) : Promise.resolve()
        }
      />
      <ConfirmActionModal
        visible={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => void confirmDelete()}
        title={`Excluir "${toDelete?.name ?? ''}"?`}
        description={`A meta some para você e para ${partnerName} na próxima sincronização. Os aportes registrados nela deixam de aparecer.`}
        accountingEffect="Nenhum saldo de conta muda: os aportes eram só registros."
        confirmLabel="Excluir meta"
        isLoading={deleting}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  list: {
    gap: spacing[6],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    marginBottom: spacing[4],
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  shares: {
    gap: spacing[2],
    marginTop: spacing[5],
  },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
  },
  shareValue: {
    ...typography.monetary.caption,
    color: colors.textPrimary,
  },
  hint: {
    ...typography.text.caption,
    color: colors.coupleLight,
    marginTop: spacing[4],
    marginBottom: spacing[5],
    fontVariant: ['tabular-nums'],
  },
  footnote: {
    ...typography.text.caption,
    color: colors.textMuted,
  },
});
