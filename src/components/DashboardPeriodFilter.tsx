import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { DashboardPeriodFilter, DashboardPeriodPreset } from '../types';
import {
  formatDateOnlyBR,
  getCurrentMonthKey,
  getPreviousMonthKey,
  getTodayDateString,
} from '../utils/formatters';
import { DateTimePickerModal } from './DateTimePickerModal';
import { ModalSheet } from './ui/ModalSheet';

interface DashboardPeriodFilterProps {
  period: DashboardPeriodFilter;
  onSelectPreset: (
    preset: DashboardPeriodPreset,
    options?: { monthKey?: string; startDate?: string; endDate?: string }
  ) => void;
}

const MONTH_SHORT_NAMES = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const QUICK_PRESETS: { key: DashboardPeriodPreset; label: string }[] = [
  { key: 'this_month', label: 'Este Mês' },
  { key: 'last_7_days', label: '7 Dias' },
  { key: 'last_month', label: 'Mês Anterior' },
  { key: 'last_3_months', label: '3 Meses' },
  { key: 'last_6_months', label: '6 Meses' },
  { key: 'this_year', label: 'Este Ano' },
  { key: 'all_time', label: 'Todo Período' },
  { key: 'custom', label: 'Personalizado' },
];

function getNextMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  let y = parseInt(yStr, 10);
  let m = parseInt(mStr, 10) + 1;
  if (m > 12) {
    m = 1;
    y += 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

export const DashboardPeriodFilterBar: React.FC<DashboardPeriodFilterProps> = ({
  period,
  onSelectPreset,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'month_year' | 'custom_range'>(
    period.preset === 'custom' ? 'custom_range' : 'month_year'
  );

  const initialYear = period.monthKey
    ? parseInt(period.monthKey.split('-')[0], 10)
    : new Date().getFullYear();
  const [pickerYear, setPickerYear] = useState<number>(
    isNaN(initialYear) ? new Date().getFullYear() : initialYear
  );

  const [customStart, setCustomStart] = useState(period.startDate);
  const [customEnd, setCustomEnd] = useState(period.endDate);
  const [pickingTarget, setPickingTarget] = useState<'start' | 'end' | null>(
    null
  );

  const currentMonthKey = getCurrentMonthKey();
  const activeMonthKey = period.monthKey || period.endDate.slice(0, 7);
  const isMonthNavigation = !!period.monthKey;

  const handleOpenModal = (defaultTab: 'month_year' | 'custom_range') => {
    setModalTab(defaultTab);
    setPickerYear(parseInt(activeMonthKey.split('-')[0], 10) || new Date().getFullYear());
    setCustomStart(period.startDate);
    setCustomEnd(period.endDate);
    setIsModalOpen(true);
  };

  const handleStepMonth = (dir: -1 | 1) => {
    const baseKey = period.monthKey || currentMonthKey;
    const nextKey =
      dir < 0 ? getPreviousMonthKey(baseKey) : getNextMonthKey(baseKey);
    onSelectPreset(nextKey === currentMonthKey ? 'this_month' : 'specific_month', {
      monthKey: nextKey,
    });
  };

  const handleApplyMonth = (monthIndexZeroBased: number) => {
    const mm = String(monthIndexZeroBased + 1).padStart(2, '0');
    const key = `${pickerYear}-${mm}`;
    onSelectPreset(key === currentMonthKey ? 'this_month' : 'specific_month', {
      monthKey: key,
    });
    setIsModalOpen(false);
  };

  const handleApplyCustom = () => {
    const s = customStart || getTodayDateString();
    const e = customEnd || getTodayDateString();
    onSelectPreset('custom', {
      startDate: s <= e ? s : e,
      endDate: s <= e ? e : s,
    });
    setIsModalOpen(false);
  };

  return (
    <View style={styles.wrapper}>
      {/* Barra Principal do Período Selecionado */}
      <View style={styles.barContainer}>
        <TouchableOpacity
          style={styles.arrowBtn}
          onPress={() =>
            isMonthNavigation
              ? handleStepMonth(-1)
              : handleOpenModal('month_year')
          }
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Período anterior"
        >
          <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.centerPill}
          onPress={() =>
            handleOpenModal(
              period.preset === 'custom' ? 'custom_range' : 'month_year'
            )
          }
          hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`Filtro temporal ativo: ${period.label}`}
        >
          <Ionicons
            name="calendar-outline"
            size={15}
            color={colors.primaryLight}
          />
          <Text style={styles.periodLabel} numberOfLines={1}>
            {period.label}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.arrowBtn}
          onPress={() =>
            isMonthNavigation
              ? handleStepMonth(1)
              : handleOpenModal('month_year')
          }
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Próximo período"
        >
          <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>


      {/* Modal Completo: Seletor Rápido Mês/Ano + Intervalo Personalizado */}
      <ModalSheet
        visible={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Filtro Temporal"
        subtitle="Salte direto para qualquer mês ou defina um intervalo"
      >
        {/* Atalhos de período (antes ficavam numa barra lateral na tela) */}
        <View style={styles.presetsGrid}>
          {QUICK_PRESETS.map((preset) => {
            const isActive =
              period.preset === preset.key ||
              (preset.key === 'this_month' &&
                period.preset === 'specific_month' &&
                period.monthKey === currentMonthKey);

            return (
              <TouchableOpacity
                key={preset.key}
                style={[styles.presetChip, isActive && styles.presetChipActive]}
                onPress={() => {
                  if (preset.key === 'custom') {
                    handleOpenModal('custom_range');
                  } else {
                    onSelectPreset(preset.key);
                    setIsModalOpen(false);
                  }
                }}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.presetChipText,
                    isActive && styles.presetChipTextActive,
                  ]}
                >
                  {preset.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={styles.modalTabs}>
          <TouchableOpacity
            style={[
              styles.modalTabBtn,
              modalTab === 'month_year' && styles.modalTabBtnActive,
            ]}
            onPress={() => setModalTab('month_year')}
          >
            <Text
              style={[
                styles.modalTabText,
                modalTab === 'month_year' && styles.modalTabTextActive,
              ]}
            >
              Mês / Ano
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.modalTabBtn,
              modalTab === 'custom_range' && styles.modalTabBtnActive,
            ]}
            onPress={() => setModalTab('custom_range')}
          >
            <Text
              style={[
                styles.modalTabText,
                modalTab === 'custom_range' && styles.modalTabTextActive,
              ]}
            >
              Data Início → Fim
            </Text>
          </TouchableOpacity>
        </View>

        {modalTab === 'month_year' ? (
          <View>
            <View style={styles.yearSwitcher}>
              <TouchableOpacity
                style={styles.yearArrowBtn}
                onPress={() => setPickerYear((y) => y - 1)}
                hitSlop={6}
              >
                <Ionicons
                  name="chevron-back"
                  size={18}
                  color={colors.textPrimary}
                />
              </TouchableOpacity>
              <Text style={styles.yearText}>{pickerYear}</Text>
              <TouchableOpacity
                style={styles.yearArrowBtn}
                onPress={() => setPickerYear((y) => y + 1)}
                hitSlop={6}
              >
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.textPrimary}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.monthsGrid}>
              {MONTH_SHORT_NAMES.map((label, idx) => {
                const mm = String(idx + 1).padStart(2, '0');
                const key = `${pickerYear}-${mm}`;
                const isSelected = activeMonthKey === key && isMonthNavigation;
                const isCurrent = key === currentMonthKey;

                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.monthCell,
                      isSelected && styles.monthCellSelected,
                      !isSelected && isCurrent && styles.monthCellCurrent,
                    ]}
                    onPress={() => handleApplyMonth(idx)}
                  >
                    <Text
                      style={[
                        styles.monthCellText,
                        isSelected && styles.monthCellTextSelected,
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={styles.customContainer}>
            <Text style={styles.customHint}>
              Escolha exatamente a data de início e de término para filtrar todos
              os gráficos e saldos do Dashboard:
            </Text>

            <View style={styles.dateRangeCards}>
              <TouchableOpacity
                style={styles.datePickCard}
                onPress={() => setPickingTarget('start')}
              >
                <Text style={styles.datePickLabel}>Data Inicial</Text>
                <View style={styles.datePickValRow}>
                  <Ionicons
                    name="calendar-outline"
                    size={16}
                    color={colors.primaryLight}
                  />
                  <Text style={styles.datePickValue}>
                    {formatDateOnlyBR(customStart)}
                  </Text>
                </View>
              </TouchableOpacity>

              <Ionicons
                name="arrow-forward"
                size={18}
                color={colors.textMuted}
              />

              <TouchableOpacity
                style={styles.datePickCard}
                onPress={() => setPickingTarget('end')}
              >
                <Text style={styles.datePickLabel}>Data Final</Text>
                <View style={styles.datePickValRow}>
                  <Ionicons
                    name="calendar-outline"
                    size={16}
                    color={colors.primaryLight}
                  />
                  <Text style={styles.datePickValue}>
                    {formatDateOnlyBR(customEnd)}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.applyCustomBtn}
              onPress={handleApplyCustom}
              activeOpacity={0.8}
            >
              <Ionicons name="checkmark-circle" size={18} color={colors.onAccent} />
              <Text style={styles.applyCustomBtnText}>Aplicar Período</Text>
            </TouchableOpacity>
          </View>
        )}
      </ModalSheet>

      {pickingTarget !== null && (
        <DateTimePickerModal
          visible={true}
          initialDateTime={
            pickingTarget === 'start'
              ? `${customStart.slice(0, 10)}T09:00`
              : `${customEnd.slice(0, 10)}T09:00`
          }
          onClose={() => setPickingTarget(null)}
          onConfirm={(dt) => {
            const clean = dt.split('T')[0];
            if (pickingTarget === 'start') {
              setCustomStart(clean);
            } else {
              setCustomEnd(clean);
            }
            setPickingTarget(null);
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 14,
  },
  barContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  arrowBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  centerPill: {
    flex: 1,
    marginHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  periodLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    flexShrink: 1,
  },
  presetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  presetsScroll: {
    gap: 8,
    paddingRight: 12,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  presetChipTextActive: {
    color: colors.primaryLight,
    fontWeight: '700',
  },
  modalTabs: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceElevated,
    borderRadius: 12,
    padding: 4,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalTabBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 9,
  },
  modalTabBtnActive: {
    backgroundColor: colors.primary,
  },
  modalTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  modalTabTextActive: {
    color: colors.onAccent,
    fontWeight: '700',
  },
  yearSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingHorizontal: 8,
  },
  yearArrowBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  yearText: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  monthsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    paddingBottom: 10,
  },
  monthCell: {
    width: '23%',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  monthCellSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryLight,
  },
  monthCellCurrent: {
    borderColor: colors.primaryLight,
  },
  monthCellText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  monthCellTextSelected: {
    color: colors.onAccent,
    fontWeight: '700',
  },
  customContainer: {
    paddingBottom: 12,
  },
  customHint: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 18,
    marginBottom: 14,
  },
  dateRangeCards: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 18,
  },
  datePickCard: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
  },
  datePickLabel: {
    fontSize: 11,
    color: colors.textMuted,
    marginBottom: 4,
    fontWeight: '600',
  },
  datePickValRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  datePickValue: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  applyCustomBtn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  applyCustomBtnText: {
    color: colors.onAccent,
    fontSize: 15,
    fontWeight: '700',
  },
});
