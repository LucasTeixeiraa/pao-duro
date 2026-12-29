import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SpendingEvent } from '../../domain/events/events';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Card, Switch } from '../ui';

interface EventToggleProps {
  event: SpendingEvent;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** Lançar: durante a viagem ou o evento, o gasto já entra nele; dá para tirar só este. */
export const EventToggle: React.FC<EventToggleProps> = ({ event, value, onChange }) => (
  <Card variant={value ? 'highlight' : 'default'} accent={event.color} padding="md">
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: withAlpha(event.color, 0.16) }]}>
        <Ionicons name="airplane" size={layout.iconMd} color={event.color} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.title} numberOfLines={1}>
          {event.name}
        </Text>
        <Text style={styles.hint}>{value ? 'Este gasto entra no total' : 'Este gasto fica de fora'}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.border, true: withAlpha(event.color, 0.5) }}
        thumbColor={value ? event.color : colors.textMuted}
        accessibilityLabel={`Contar em ${event.name}`}
      />
    </View>
  </Card>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[6] },
  icon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  hint: { ...typography.text.caption, color: colors.textSecondary },
});
