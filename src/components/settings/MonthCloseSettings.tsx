import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { describeMonthCloseDay, useMonthCloseDay } from '../../hooks/useMonthCloseDay';
import { useReportExport } from '../../hooks/useReportExport';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Chip, ModalSheet } from '../ui';
import { SettingsGroup, SettingsRow } from './SettingsRow';

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/** Grupo "Mês e relatórios" de Ajustes: calendário, revisão da semana, fechamento do mês e relatório. */
export const MonthCloseSettings: React.FC = () => {
  const router = useRouter();
  const [day, setDay] = useMonthCloseDay();
  const [open, setOpen] = useState(false);
  const { exportReport, exporting, periodLabel } = useReportExport();

  const choose = (value: Parameters<typeof setDay>[0]) => {
    setDay(value);
    setOpen(false);
  };

  return (
    <>
      <SettingsGroup title="Mês e relatórios">
        <SettingsRow
          icon="calendar-outline"
          color={colors.secondary}
          label="Calendário"
          description="Vencimentos, faturas e lançamentos dia a dia"
          onPress={() => router.push('/calendar')}
          divider
        />
        <SettingsRow
          icon="checkbox-outline"
          color={colors.info}
          label="Revisão da semana"
          description="Dois minutos para conferir o que ficou para trás"
          onPress={() => router.push('/weekly-review')}
          divider
        />
        <SettingsRow
          icon="calendar-number-outline"
          color={colors.secondary}
          label="Dia de fechamento"
          description="A partir dele o Início sugere fechar o mês"
          badge={describeMonthCloseDay(day)}
          onPress={() => setOpen(true)}
          divider
        />
        <SettingsRow
          icon="checkmark-done-outline"
          color={colors.income}
          label="Fechar um mês"
          description="Prévia, checklist e resumo, em qualquer data"
          onPress={() => router.push('/month-close')}
          divider
        />
        <SettingsRow
          icon="document-text-outline"
          label="Relatório em PDF"
          description={exporting ? 'Gerando…' : `Resumo de ${periodLabel}`}
          onPress={() => void exportReport()}
        />
      </SettingsGroup>

      <ModalSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Dia de fechamento"
        subtitle="Quando o mês passa a ser oferecido para fechar"
      >
        <View style={styles.body}>
          <Chip
            label="Último dia útil"
            icon="briefcase-outline"
            selected={day === 'last_business_day'}
            onPress={() => choose('last_business_day')}
          />
          <Text style={styles.label}>Ou um dia fixo</Text>
          <View style={styles.grid}>
            {DAYS.map((d) => (
              <Chip key={d} label={String(d)} selected={day === d} onPress={() => choose(d)} />
            ))}
          </View>
          <Text style={styles.caption}>
            Em meses mais curtos vale o último dia do mês. O último dia útil considera só fins de semana, não
            feriados. Você pode fechar qualquer mês a qualquer hora pelo atalho “Fechar um mês”.
          </Text>
        </View>
      </ModalSheet>
    </>
  );
};

const styles = StyleSheet.create({
  body: {
    gap: spacing[6],
  },
  label: {
    ...typography.text.bodyStrong,
    color: colors.textPrimary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[4],
  },
  caption: {
    ...typography.text.caption,
    color: colors.textSecondary,
  },
});
