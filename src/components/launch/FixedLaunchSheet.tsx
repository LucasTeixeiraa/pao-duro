import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { closeFixedLaunch, requestFixedLaunch, useFixedLaunchRequest } from '../../hooks/fixedLaunchStore';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { FixedLaunchForm } from '../fixed/FixedLaunchForm';
import { ModalSheet } from '../ui';

/**
 * Folha de lançar ou ignorar uma conta fixa, montada uma vez no layout das abas. Abre por
 * `requestFixedLaunch` (aviso, widget, Início, Calendário ou logo depois de cadastrar).
 */
export const FixedLaunchHost: React.FC = () => {
  const request = useFixedLaunchRequest();
  const { fixedExpenses, isLoading } = useFinancial();
  // Mantém o conteúdo durante a animação de fechar
  const [lastRequest, setLastRequest] = useState(request);
  if (request && request !== lastRequest) setLastRequest(request);
  const shown = request ?? lastRequest;
  const fe = shown ? fixedExpenses.find((f) => f.id === shown.fixedExpenseId) : undefined;

  // A fixa foi excluída depois do aviso: não há o que lançar
  const orphan = !!request && !fe && !isLoading;
  useEffect(() => {
    if (orphan) closeFixedLaunch();
  }, [orphan]);

  return (
    <ModalSheet
      visible={!!request && !!fe}
      onClose={closeFixedLaunch}
      title={fe?.title ?? 'Conta fixa'}
      subtitle="Conta fixa"
    >
      {shown && fe ? (
        <FixedLaunchForm
          key={`${shown.fixedExpenseId}:${shown.dueDate}`}
          request={shown}
          fixedExpense={fe}
          onDone={closeFixedLaunch}
        />
      ) : null}
    </ModalSheet>
  );
};

interface FixedPillProps {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  /** Ação secundária (Ignorar, Desfazer): sem o destaque do verde */
  quiet?: boolean;
}

/** Botão das linhas de conta fixa: alvo de 48dp, pílula menor por dentro. */
export const FixedPill: React.FC<FixedPillProps> = ({ label, accessibilityLabel, onPress, quiet = false }) => (
  <TouchableOpacity
    style={styles.touch}
    onPress={onPress}
    activeOpacity={0.7}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
  >
    <View style={[styles.pill, quiet && styles.pillQuiet]}>
      <Text style={[styles.text, quiet && styles.textQuiet]}>{label}</Text>
    </View>
  </TouchableOpacity>
);

interface LaunchFixedButtonProps {
  fixedExpenseId: string;
  dueDate: string;
  title: string;
}

/** "Lançar" das listas de contas: abre a folha, que também deixa ignorar. */
export const LaunchFixedButton: React.FC<LaunchFixedButtonProps> = ({ fixedExpenseId, dueDate, title }) => (
  <FixedPill
    label="Lançar"
    accessibilityLabel={`Lançar ${title}`}
    onPress={() => requestFixedLaunch({ fixedExpenseId, dueDate })}
  />
);

const styles = StyleSheet.create({
  touch: {
    minHeight: layout.touchTarget,
    minWidth: layout.touchTarget,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pill: {
    paddingHorizontal: spacing[8],
    paddingVertical: spacing[3],
    borderRadius: radius.full,
    backgroundColor: withAlpha(colors.primary, 0.16),
  },
  pillQuiet: {
    backgroundColor: colors.surfaceElevated,
  },
  text: {
    ...typography.text.caption,
    color: colors.primaryLight,
    fontWeight: '700',
  },
  textQuiet: {
    color: colors.textSecondary,
  },
});
