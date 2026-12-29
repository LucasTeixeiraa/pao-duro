import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { formatClosurePeriod } from '../../domain/closures';
import { useSettlementPreview } from '../../hooks/useSettlementPreview';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { capitalizeFirst, formatCurrency, formatMonthYearBR, formatPercentage, maskValue } from '../../utils/formatters';
import { Button, Card, CardDivider, Chip, MoneyText } from '../ui';

type Settlement = ReturnType<typeof useSettlementPreview>;

interface SettlementResultCardProps {
  s: Settlement;
  partnerName: string;
  isPrivacyMode: boolean;
  onConfirm: () => void;
  onPix: () => void;
}

const Line: React.FC<{
  label: string;
  amount: number;
  signed?: boolean;
  privacy: boolean;
  strong?: boolean;
  color?: string;
}> = ({ label, amount, signed, privacy, strong, color }) => (
  <View style={styles.line}>
    <Text style={[styles.lineLabel, strong && styles.strong]} numberOfLines={2}>
      {label}
    </Text>
    <MoneyText
      value={amount}
      signed={signed}
      privacy={privacy}
      style={[styles.lineValue, strong && styles.strong, color ? { color } : null]}
    />
  </View>
);

const Notice: React.FC<{ tone: 'danger' | 'warning' | 'info'; text: string }> = ({ tone, text }) => {
  const color = tone === 'danger' ? colors.danger : tone === 'warning' ? colors.warning : colors.info;
  const bg = tone === 'danger' ? colors.dangerSoft : tone === 'warning' ? colors.warningSoft : colors.infoSoft;
  return (
    <View style={[styles.notice, { backgroundColor: bg }]}>
      <Ionicons
        name={tone === 'info' ? 'information-circle-outline' : 'warning-outline'}
        size={layout.iconSm}
        color={color}
      />
      <Text style={[styles.noticeText, { color }]}>{text}</Text>
    </View>
  );
};

/** Resultado do lote: quem paga, conta detalhada, avisos, conta do acerto e confirmação. */
export const SettlementResultCard: React.FC<SettlementResultCardProps> = ({
  s,
  partnerName,
  isPrivacyMode,
  onConfirm,
  onPix,
}) => {
  const money = (value: number) => maskValue(formatCurrency(value), isPrivacyMode);
  const { preview, validation, hasNet } = s;
  const receives = preview.netReceiver === 'me';

  const tint = !hasNet ? colors.coupleLight : receives ? colors.income : colors.expense;
  const diff = preview.myPaid - preview.myFairShare;

  return (
    <Card variant="highlight" accent={colors.couple}>
      <Text style={styles.overline}>Cálculo do ajuste</Text>
      <Text style={[styles.headline, { color: tint }]} numberOfLines={1} adjustsFontSizeToFit>
        {preview.itemCount === 0 ? (
          'Nada para acertar'
        ) : !hasNet ? (
          'Ninguém deve nada'
        ) : receives ? (
          <>
            Você recebe <MoneyText value={preview.netAmount} privacy={isPrivacyMode} />
          </>
        ) : (
          <>
            Você paga <MoneyText value={preview.netAmount} privacy={isPrivacyMode} />
          </>
        )}
      </Text>
      {preview.periodStart && preview.periodEnd ? (
        <Text style={styles.caption}>
          {preview.itemCount} {preview.itemCount === 1 ? 'despesa' : 'despesas'} de{' '}
          {formatClosurePeriod(preview.periodStart, preview.periodEnd)}
        </Text>
      ) : (
        <Text style={styles.caption}>Nenhuma despesa dividida em aberto neste escopo.</Text>
      )}

      {preview.itemCount > 0 && (
        <>
          <CardDivider style={styles.divider} />
          <Line label="Total dividido" amount={preview.totalShared} privacy={isPrivacyMode} />
          <Line label="Você pagou" amount={preview.myPaid} privacy={isPrivacyMode} />
          <Line label={`${capitalizeFirst(partnerName)} pagou`} amount={preview.partnerPaid} privacy={isPrivacyMode} />
          <Line label="Sua parte justa" amount={preview.myFairShare} privacy={isPrivacyMode} />
          <Line label={`Parte de ${partnerName}`} amount={preview.partnerFairShare} privacy={isPrivacyMode} />
          <Line
            label="Você pagou − sua parte"
            amount={diff}
            signed
            privacy={isPrivacyMode}
            strong
            color={tint}
          />
          <Text style={[styles.caption, styles.weights]}>
            {preview.months
              .map((m) => `${formatMonthYearBR(m)}: você ${formatPercentage(preview.weightsByMonth[m] ?? 50, 2)}`)
              .join(' · ')}
            {'. Despesas com percentual próprio usam o delas.'}
          </Text>
        </>
      )}

      {validation.blocking.includes('invalid_period') && (
        <Notice tone="danger" text="Período inválido: a data final não pode ser no futuro nem antes da inicial." />
      )}
      {validation.blocking.includes('overlap') && (
        <Notice tone="danger" text="Este período cruza com um acerto já feito. Escolha outras datas ou desfaça o acerto anterior." />
      )}
      {validation.warnings.includes('backdated_items') && (
        <Notice
          tone="info"
          text="Entraram despesas com data anterior ao último acerto (lançadas depois dele). Elas vão neste lote."
        />
      )}

      {hasNet && preview.itemCount > 0 && (
        <>
          <Text style={[styles.label, styles.accountLabel]}>
            {receives ? 'Conta que recebe' : 'Conta que paga'}
          </Text>
          <View style={styles.chips}>
            {s.activeAccounts.map((a) => (
              <Chip
                key={a.id}
                label={a.name}
                color={colors.couple}
                selected={a.id === s.accountId}
                onPress={() => s.setAccountId(a.id)}
              />
            ))}
          </View>
          {s.activeAccounts.length === 0 && <Notice tone="warning" text="Cadastre uma conta na Carteira para registrar o acerto." />}
        </>
      )}

      {validation.warnings.includes('insufficient_balance') && s.account && (
        <View style={styles.ackBox}>
          <Notice
            tone="danger"
            text={`Saldo insuficiente: ${s.account.name} tem ${money(s.account.balance)} e o acerto é de ${money(preview.netAmount)}. A conta vai ficar negativa.`}
          />
          <Pressable
            style={styles.ackRow}
            onPress={() => s.setAcknowledged(!s.acknowledged)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: s.acknowledged }}
          >
            <Ionicons
              name={s.acknowledged ? 'checkbox' : 'square-outline'}
              size={layout.iconMd}
              color={s.acknowledged ? colors.danger : colors.textSecondary}
            />
            <Text style={styles.ackText}>Estou ciente e quero registrar mesmo assim</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.actions}>
        {hasNet && preview.itemCount > 0 ? (
          <Button
            label={receives ? 'Cobrar com Pix' : 'Pagar com Pix'}
            icon="qr-code-outline"
            variant="secondary"
            fullWidth
            onPress={onPix}
          />
        ) : null}
        <Button
          label={hasNet ? 'Confirmar acerto' : 'Marcar como acertado'}
          icon="checkmark-done"
          fullWidth
          // Indisponível: botão neutro, para não parecer a ação principal da tela
          variant={s.canConfirm || s.isConfirming ? 'primary' : 'secondary'}
          disabled={!s.canConfirm}
          loading={s.isConfirming}
          onPress={onConfirm}
        />
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  overline: {
    ...typography.text.overline,
    color: colors.coupleLight,
  },
  headline: {
    ...typography.monetary.title,
    marginTop: spacing[2],
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  label: {
    ...typography.text.bodyStrong,
    color: colors.textPrimary,
  },
  divider: {
    marginVertical: spacing[6],
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing[6],
    paddingVertical: spacing[2],
  },
  lineLabel: {
    ...typography.text.body,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  lineValue: {
    ...typography.monetary.body,
    color: colors.textPrimary,
  },
  strong: {
    ...typography.text.bodyStrong,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  weights: {
    marginTop: spacing[4],
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[4],
    borderRadius: radius.md,
    padding: spacing[6],
    marginTop: spacing[6],
  },
  noticeText: {
    ...typography.text.caption,
    flex: 1,
  },
  accountLabel: {
    marginTop: spacing[8],
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
    marginTop: spacing[4],
  },
  ackBox: {
    gap: spacing[2],
  },
  ackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    minHeight: layout.touchTarget,
  },
  ackText: {
    ...typography.text.body,
    color: colors.textPrimary,
    flex: 1,
  },
  actions: {
    marginTop: spacing[8],
    gap: spacing[4],
  },
});
