import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { usePendingInboxCount } from '../../hooks/useNotificationInbox';
import { colors, withAlpha } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

/** Aviso discreto no Início quando há notificações do banco esperando na fila. Some quando a fila está vazia. */
export const InboxHomeNotice: React.FC = () => {
  const router = useRouter();
  const count = usePendingInboxCount();
  if (count === 0) return null;

  const label = count === 1 ? '1 aviso do banco para lançar' : `${count} avisos do banco para lançar`;
  return (
    <Pressable
      onPress={() => router.push('/notification-inbox')}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Ionicons name="notifications-outline" size={16} color={colors.primaryLight} />
      <Text style={styles.label}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  pill: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[6],
    borderRadius: radius.full,
    backgroundColor: withAlpha(colors.primary, 0.12),
  },
  pressed: {
    opacity: 0.7,
  },
  label: {
    ...typography.text.caption,
    flex: 1,
    color: colors.textPrimary,
  },
});
