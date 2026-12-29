import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';

export type NoticeTone = 'danger' | 'warning' | 'info' | 'success';

const TONES: Record<NoticeTone, { color: string; bg: string; icon: React.ComponentProps<typeof Ionicons>['name'] }> = {
  danger: { color: colors.danger, bg: colors.dangerSoft, icon: 'warning-outline' },
  warning: { color: colors.warning, bg: colors.warningSoft, icon: 'alert-circle-outline' },
  info: { color: colors.info, bg: colors.infoSoft, icon: 'information-circle-outline' },
  success: { color: colors.income, bg: colors.incomeSoft, icon: 'checkmark-circle-outline' },
};

/** Aviso em faixa colorida (fechamento do mês e travas de edição). */
export const MonthNotice: React.FC<{ tone: NoticeTone; text: string; title?: string }> = ({ tone, text, title }) => {
  const t = TONES[tone];
  return (
    <View style={[styles.notice, { backgroundColor: t.bg }]} accessibilityRole="alert">
      <Ionicons name={t.icon} size={layout.iconSm} color={t.color} />
      <View style={styles.body}>
        {title ? <Text style={[styles.title, { color: t.color }]}>{title}</Text> : null}
        <Text style={[styles.text, { color: title ? colors.textPrimary : t.color }]}>{text}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[4],
    borderRadius: radius.md,
    padding: spacing[6],
    marginTop: spacing[6],
  },
  body: {
    flex: 1,
    gap: spacing[1],
  },
  title: {
    ...typography.text.bodyStrong,
  },
  text: {
    ...typography.text.caption,
  },
});
