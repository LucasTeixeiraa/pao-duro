import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { isWeb } from '../../constants/platform';
import { MonthCloseChecklist, MonthCloseStep, MonthCloseStepId } from '../../domain/closures';
import { requestFixedLaunch } from '../../hooks/fixedLaunchStore';
import { MonthPendingFixed } from '../../hooks/useMonthClose';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatCurrency, maskValue } from '../../utils/formatters';
import { Badge, Button, Card, Chip } from '../ui';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

interface MonthChecklistProps {
  steps: MonthCloseStep[];
  checklist: MonthCloseChecklist;
  onMark: (id: MonthCloseStepId, status: 'done' | 'skipped' | null) => void;
  pendingFixed: MonthPendingFixed[];
  invoicesToPay: { id: string; title: string; amount: number }[];
  coupleOpenItems: number;
  result: number;
  backupConnected: boolean;
  isPrivacyMode: boolean;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Por que o passo não entra neste fechamento (o genérico vale para o resto). */
const NOT_APPLICABLE: Partial<Record<MonthCloseStepId, string>> = {
  backup: 'Google Drive não conectado. Se quiser backup na nuvem, conecte em Ajustes.',
  surplus: 'Não sobrou dinheiro neste mês.',
  couple: 'A conta do casal não está ativa.',
};

/** Passo 2: checklist acionável (abrir a tela certa, marcar como feito ou pular). */
export const MonthChecklist: React.FC<MonthChecklistProps> = ({
  steps,
  checklist,
  onMark,
  pendingFixed,
  invoicesToPay,
  coupleOpenItems,
  result,
  backupConnected,
  isPrivacyMode,
}) => {
  const router = useRouter();
  const money = (value: number) => maskValue(formatCurrency(value), isPrivacyMode);
  const manual = new Set([...(checklist.done ?? []), ...(checklist.skipped ?? [])]);

  const META: Record<MonthCloseStepId, { icon: IconName; title: string; pending: string; ok: string; action?: { label: string; go: () => void } }> = {
    fixed_expenses: {
      icon: 'repeat',
      title: 'Contas fixas lançadas',
      pending: `${plural(pendingFixed.length, 'conta fixa sem lançamento', 'contas fixas sem lançamento')}. Toque para lançar ou ignorar.`,
      ok: 'Todas as contas fixas do mês foram lançadas ou ignoradas.',
      action: { label: 'Ver calendário', go: () => router.push('/calendar') },
    },
    invoices: {
      icon: 'card-outline',
      title: 'Faturas pagas',
      pending:
        invoicesToPay.map((i) => `${i.title} (${money(i.amount)})`).join(', ') +
        (invoicesToPay.length === 1 ? ' vence até o fim do mês.' : ' vencem até o fim do mês.'),
      ok: 'Nenhuma fatura vencendo no mês está em aberto.',
      action: { label: 'Abrir Carteira', go: () => router.push('/cards') },
    },
    balances: {
      icon: 'wallet-outline',
      title: 'Saldos conferidos',
      pending: 'Compare o saldo de cada conta com o do banco e ajuste o que estiver diferente.',
      ok: 'Saldos conferidos.',
      action: { label: 'Abrir Carteira', go: () => router.push('/cards') },
    },
    surplus: {
      icon: 'trending-up',
      title: 'Sobra guardada',
      pending: `Sobraram ${money(result)}. Que tal mandar para uma caixinha?`,
      ok: 'Sobra do mês encaminhada.',
      action: { label: 'Ver caixinhas', go: () => router.push('/cards') },
    },
    couple: {
      icon: 'people-outline',
      title: 'Acerto do casal',
      pending: `${plural(coupleOpenItems, 'despesa dividida do mês ainda sem acerto', 'despesas divididas do mês ainda sem acerto')}.`,
      ok: 'As despesas divididas do mês já foram acertadas.',
      action: {
        label: 'Calcular o ajuste',
        go: () =>
          router.push({ pathname: '/goals', params: { tab: 'couple', view: 'settlement', at: String(Date.now()) } }),
      },
    },
    backup: {
      icon: 'cloud-upload-outline',
      title: isWeb ? 'Backup em arquivo' : 'Backup no Drive',
      pending: backupConnected
        ? 'O último backup é anterior à data de fechamento. Faça um agora para guardar o mês.'
        : 'Conecte o Google Drive para guardar uma cópia.',
      ok: 'Backup feito depois da data de fechamento.',
      action: { label: 'Abrir backup', go: () => router.push({ pathname: '/settings', params: { open: 'backup' } }) },
    },
  };

  return (
    <Card variant="default" padding="none">
      {steps.map((step, index) => {
        const meta = META[step.id];
        const na = step.status === 'not_applicable';
        const done = step.status === 'done';
        const skipped = step.status === 'skipped';
        const icon: IconName = done ? 'checkmark-circle' : skipped ? 'play-skip-forward-circle' : na ? 'remove-circle-outline' : meta.icon;
        const tint = done ? colors.income : skipped ? colors.textMuted : na ? colors.textMuted : colors.warning;
        const isManual = manual.has(step.id);
        // Marcado à mão: mantém o texto do item e mostra o selo "Feito"/"Pulado"
        const text = na
          ? (NOT_APPLICABLE[step.id] ?? 'Não se aplica neste mês.')
          : done && !isManual
            ? meta.ok
            : meta.pending;
        return (
          <View key={step.id} style={[styles.row, index > 0 && styles.divider, na && styles.muted]}>
            <View style={styles.head}>
              <Ionicons name={icon} size={layout.iconMd} color={tint} />
              <View style={styles.body}>
                <View style={styles.titleRow}>
                  <Text style={styles.title}>{meta.title}</Text>
                  {isManual && done ? <Badge label="Feito" color={colors.income} size="sm" /> : null}
                  {skipped ? <Badge label="Pulado" color={colors.textMuted} size="sm" /> : null}
                </View>
                <Text style={styles.text}>{text}</Text>
              </View>
            </View>
            {step.id === 'fixed_expenses' && step.status === 'pending' ? (
              <View style={styles.actions}>
                {pendingFixed.map((f) => (
                  <Chip
                    key={f.id}
                    label={`${f.title} · ${f.dueDate.slice(8)}/${f.dueDate.slice(5, 7)}`}
                    onPress={() => requestFixedLaunch({ fixedExpenseId: f.fixedExpenseId, dueDate: f.dueDate })}
                  />
                ))}
              </View>
            ) : null}
            {step.status === 'pending' ? (
              <View style={styles.actions}>
                {meta.action ? (
                  <Button label={meta.action.label} variant="secondary" size="sm" icon="open-outline" onPress={meta.action.go} />
                ) : null}
                {/* Feito e Pular quebram juntos, nunca o "Pular" sozinho */}
                <View style={styles.markGroup}>
                  <Button label="Feito" variant="ghost" size="sm" icon="checkmark" onPress={() => onMark(step.id, 'done')} />
                  <Button label="Pular" variant="ghost" size="sm" onPress={() => onMark(step.id, 'skipped')} />
                </View>
              </View>
            ) : isManual ? (
              <View style={styles.actions}>
                <Button label="Desmarcar" variant="ghost" size="sm" icon="arrow-undo" onPress={() => onMark(step.id, null)} />
              </View>
            ) : null}
          </View>
        );
      })}
    </Card>
  );
};

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: spacing[8],
    paddingVertical: spacing[6],
    gap: spacing[4],
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  muted: {
    opacity: 0.55,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[6],
  },
  body: {
    flex: 1,
    gap: spacing[1],
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
  title: {
    ...typography.text.bodyStrong,
    color: colors.textPrimary,
  },
  markGroup: {
    flexDirection: 'row',
    gap: spacing[4],
  },
  text: {
    ...typography.text.caption,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
    paddingLeft: layout.iconMd + spacing[6],
  },
});
