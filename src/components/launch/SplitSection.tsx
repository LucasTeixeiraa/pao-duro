import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LaunchForm } from '../../hooks/useLaunchForm';
import { usePartnerName } from '../../hooks/usePartnerName';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { fromCents } from '../../utils/currencyMath';
import { capitalizeFirst, formatPercentage } from '../../utils/formatters';
import { Badge, Card, CardDivider, Chip, MoneyText, Switch } from '../ui';

const pctText = (value: number) => String(value).replace('.', ',');

/**
 * Rateio da despesa com a outra pessoa. Só deve ser renderizado quando
 * `form.canSplit` (há conta compartilhada ativa). O percentual vem
 * pré-preenchido pela proporção das rendas e pode ser editado.
 */
export const SplitSection: React.FC<{ form: LaunchForm }> = ({ form }) => {
  const { isShared, mySplitPct, partnerSplitPct, defaultMyPct, splitEdited, cents } = form;
  const partnerName = usePartnerName();
  // Rascunho só enquanto o campo está em edição; fora disso mostra o percentual em vigor
  const [draft, setDraft] = useState<string | null>(null);
  const myInput = draft ?? pctText(mySplitPct);

  const handleChangeInput = (text: string) => {
    const clean = text.replace(/[^0-9.,]/g, '');
    setDraft(clean);
    const value = parseFloat(clean.replace(',', '.'));
    if (!isNaN(value)) form.setMySplitPct(value);
  };
  const pick = (action: () => void) => () => {
    setDraft(null);
    action();
  };

  // Regra do resto: a minha parte arredonda e a outra fica com a diferença
  const myCents = Math.round((cents * mySplitPct) / 100);
  const partnerCents = cents - myCents;

  return (
    <Card variant={isShared ? 'highlight' : 'default'} accent={colors.couple}>
      <View style={styles.toggleRow}>
        <View style={styles.icon}>
          <Ionicons name="people" size={layout.iconMd} color={colors.coupleLight} />
        </View>
        <View style={styles.texts}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>Dividir esta despesa</Text>
            {form.splitByRule ? <Badge label="pela regra" color={colors.couple} size="sm" /> : null}
          </View>
          <Text style={styles.subtitle}>
            {isShared
              ? `Você ${formatPercentage(mySplitPct, 2)} · ${partnerName} ${formatPercentage(partnerSplitPct, 2)}`
              : 'Só sua: não entra no acerto do casal'}
          </Text>
        </View>
        <Switch
          value={isShared}
          onValueChange={form.toggleShared}
          trackColor={{ false: colors.border, true: colors.coupleDark }}
          thumbColor={isShared ? colors.coupleLight : colors.textMuted}
          accessibilityLabel={
            form.splitByRule
              ? 'Dividir esta despesa com a outra pessoa (ligado pela regra de divisão)'
              : 'Dividir esta despesa com a outra pessoa'
          }
        />
      </View>

      {isShared ? (
        <>
          <CardDivider style={styles.divider} />
          <View style={styles.chips}>
            <Chip
              label={`Proporcional (${formatPercentage(defaultMyPct, 2)})`}
              color={colors.couple}
              selected={!splitEdited}
              onPress={pick(form.resetSplitToDefault)}
            />
            <Chip
              label="50/50"
              color={colors.couple}
              selected={splitEdited && mySplitPct === 50}
              onPress={pick(() => form.setMySplitPct(50))}
            />
            <Chip
              label={`Tudo de ${partnerName}`}
              color={colors.couple}
              selected={splitEdited && mySplitPct === 0}
              onPress={pick(() => form.setMySplitPct(0))}
            />
          </View>

          <View style={styles.editRow}>
            <Text style={styles.editLabel}>Minha parte (%)</Text>
            <TextInput
              style={styles.input}
              value={myInput}
              onChangeText={handleChangeInput}
              onBlur={() => setDraft(null)}
              keyboardType="decimal-pad"
              maxLength={6}
              selectTextOnFocus
              placeholder="50"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Minha parte em porcentagem"
            />
          </View>

          {cents > 0 ? (
            <View style={styles.preview}>
              <View style={styles.previewItem}>
                <Text style={styles.previewLabel}>Você</Text>
                <MoneyText value={fromCents(myCents)} style={styles.previewValue} />
              </View>
              <View style={styles.previewItem}>
                <Text style={styles.previewLabel}>{capitalizeFirst(partnerName)}</Text>
                <MoneyText value={fromCents(partnerCents)} style={styles.previewValue} />
              </View>
            </View>
          ) : null}
        </>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.coupleSoft,
  },
  texts: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
  title: {
    ...typography.text.cardTitle,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    marginVertical: spacing[6],
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing[6],
  },
  editLabel: {
    ...typography.text.body,
    color: colors.textSecondary,
  },
  input: {
    minWidth: 88,
    minHeight: layout.touchTarget,
    textAlign: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
    color: colors.textPrimary,
    ...typography.monetary.body,
  },
  preview: {
    flexDirection: 'row',
    gap: spacing[8],
    marginTop: spacing[6],
  },
  previewItem: {
    flex: 1,
  },
  previewLabel: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
  previewValue: {
    ...typography.monetary.body,
    color: colors.textPrimary,
  },
});
