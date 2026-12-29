import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { formatClosurePeriod } from '../../domain/closures';
import { SettlementScopeMode } from '../../hooks/useSettlementPreview';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { formatDateOnlyBR } from '../../utils/formatters';
import { DateTimePickerModal } from '../DateTimePickerModal';
import { Card, SegmentedControl } from '../ui';

const MODES = [
  { key: 'open_until', label: 'Em aberto até' },
  { key: 'custom_range', label: 'Período' },
] as const;

type DateField = 'until' | 'start' | 'end';

interface SettlementScopeCardProps {
  mode: SettlementScopeMode;
  onModeChange: (mode: SettlementScopeMode) => void;
  until: string;
  rangeStart: string;
  rangeEnd: string;
  onChangeDate: (field: DateField, day: string) => void;
  /** Despesas divididas em aberto, de todas as datas */
  openCount: number;
}

const DateButton: React.FC<{ label: string; value: string; onPress: () => void }> = ({ label, value, onPress }) => (
  <Pressable
    onPress={onPress}
    style={({ pressed }) => [styles.dateButton, pressed && styles.pressed]}
    accessibilityRole="button"
    accessibilityLabel={`${label}: ${formatDateOnlyBR(value)}. Toque para mudar.`}
  >
    <Text style={styles.caption}>{label}</Text>
    <View style={styles.dateRow}>
      <Ionicons name="calendar-outline" size={layout.iconSm} color={colors.coupleLight} />
      <Text style={styles.dateText}>{formatDateOnlyBR(value)}</Text>
    </View>
  </Pressable>
);

/** Escolha do lote: tudo em aberto até uma data (padrão) ou um período fechado. */
export const SettlementScopeCard: React.FC<SettlementScopeCardProps> = ({
  mode,
  onModeChange,
  until,
  rangeStart,
  rangeEnd,
  onChangeDate,
  openCount,
}) => {
  const [editing, setEditing] = useState<DateField | null>(null);
  const current = editing === 'until' ? until : editing === 'start' ? rangeStart : rangeEnd;

  return (
    <Card variant="default">
      <Text style={styles.title}>O que entra no acerto</Text>
      <Text style={styles.caption}>
        {openCount === 0
          ? 'Nenhuma despesa dividida em aberto.'
          : `${openCount} ${openCount === 1 ? 'despesa dividida em aberto' : 'despesas divididas em aberto'} no total.`}
      </Text>
      <SegmentedControl options={MODES} value={mode} onChange={onModeChange} style={styles.segment} />
      {mode === 'open_until' ? (
        <DateButton label="Tudo em aberto até" value={until} onPress={() => setEditing('until')} />
      ) : (
        <>
          <View style={styles.rangeRow}>
            <View style={styles.flex}>
              <DateButton label="De" value={rangeStart} onPress={() => setEditing('start')} />
            </View>
            <View style={styles.flex}>
              <DateButton label="Até" value={rangeEnd} onPress={() => setEditing('end')} />
            </View>
          </View>
          <Text style={styles.caption}>Período: {formatClosurePeriod(rangeStart, rangeEnd)}</Text>
        </>
      )}

      <DateTimePickerModal
        dateOnly
        visible={editing !== null}
        initialDateTime={`${current}T12:00`}
        onClose={() => setEditing(null)}
        onConfirm={(value) => {
          if (editing) onChangeDate(editing, value.slice(0, 10));
          setEditing(null);
        }}
      />
    </Card>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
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
  segment: {
    marginVertical: spacing[6],
  },
  rangeRow: {
    flexDirection: 'row',
    gap: spacing[4],
    marginBottom: spacing[4],
  },
  dateButton: {
    minHeight: layout.touchTarget,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    gap: spacing[1],
  },
  pressed: {
    backgroundColor: colors.pressed,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  dateText: {
    ...typography.text.bodyStrong,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
});
