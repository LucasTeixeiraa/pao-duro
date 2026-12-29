import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { TransactionLockInfo } from '../../domain/closures';
import { colors } from '../../theme/colors';
import { layout, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { MonthNotice } from '../monthClose/MonthNotice';
import { Button, ModalSheet } from '../ui';

const TITLES: Record<TransactionLockInfo['kind'], string> = {
  settled: 'Gasto já acertado',
  settlement_transfer: 'Lançamento do acerto do casal',
  month_closed: 'Mês fechado',
};

/** Faixa no topo da edição: por que o lançamento está travado ou marcado. */
export const TransactionLockBanner: React.FC<{ lock: TransactionLockInfo }> = ({ lock }) => (
  <MonthNotice tone={lock.blocking ? 'warning' : 'info'} title={TITLES[lock.kind]} text={lock.message} />
);

/** Envolve campos travados pelo acerto: sem toque, apagados e com o cadeado. */
export const LockedFields: React.FC<{ locked: boolean; children: React.ReactNode }> = ({ locked, children }) => {
  if (!locked) return <>{children}</>;
  return (
    <View accessibilityState={{ disabled: true }}>
      <View style={styles.tag}>
        <Ionicons name="lock-closed" size={layout.iconSm - 4} color={colors.warning} />
        <Text style={styles.tagText}>Travado pelo acerto do casal</Text>
      </View>
      <View pointerEvents="none" style={styles.dim}>
        {children}
      </View>
    </View>
  );
};

interface TransactionLockSheetProps {
  lock: TransactionLockInfo | null;
  /** O que o usuário tentou: 'delete' ou 'open' */
  attempt: 'delete' | 'open';
  onClose: () => void;
}

/** Aviso ao tentar excluir ou abrir um lançamento travado, com atalho para A Dois. */
export const TransactionLockSheet: React.FC<TransactionLockSheetProps> = ({ lock, attempt, onClose }) => {
  const router = useRouter();
  return (
    <ModalSheet
      visible={lock !== null}
      onClose={onClose}
      title={attempt === 'delete' ? 'Não dá para excluir' : lock ? TITLES[lock.kind] : ''}
      subtitle={lock?.periodLabel ? `Acerto de ${lock.periodLabel}` : undefined}
    >
      {lock ? (
        <View style={styles.sheet}>
          <MonthNotice tone="warning" text={attempt === 'delete' ? lock.deleteMessage : lock.message} />
          <Button
            label="Ir para Cálculo do ajuste"
            icon="calculator-outline"
            fullWidth
            onPress={() => {
              onClose();
              router.push({
                pathname: '/goals',
                params: { tab: 'couple', view: 'settlement', at: String(Date.now()) },
              });
            }}
          />
          <Button label="Entendi" variant="ghost" fullWidth onPress={onClose} />
        </View>
      ) : null}
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    marginTop: spacing[6],
    marginBottom: spacing[3],
  },
  tagText: {
    ...typography.text.caption,
    color: colors.warning,
  },
  // Bem apagado: até um controle ligado (verde) tem que parecer inativo
  dim: {
    opacity: 0.35,
  },
  sheet: {
    gap: spacing[6],
  },
});
