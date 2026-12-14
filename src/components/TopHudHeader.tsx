import React from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { AppLogo } from './ui/AppLogo';
import { useFinancial } from '../context/FinancialContext';
import { colors } from '../theme/colors';

interface TopHudHeaderProps {
  style?: ViewStyle;
  /** Pílula de mês (padrão: sim). O Início usa o próprio filtro de período. */
  showMonthPill?: boolean;
  /** Atalhos extras da tela (ex.: menu `⋯` do Início), exibidos à direita de Ajustes */
  actions?: React.ReactNode;
}

const MONTH_NAMES_SHORT = [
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

function formatPillMonth(monthKey: string): string {
  const parts = monthKey.split('-');
  if (parts.length < 2) return monthKey;
  const year = parts[0];
  const monthNum = parseInt(parts[1], 10);
  const label = MONTH_NAMES_SHORT[monthNum - 1] || parts[1];
  return `${label} ${year}`;
}

/**
 * Cabeçalho compacto do Pão Duro
 * - Esquerda: logo compacto + Seletor de Mês em pílula com suporte a swipe horizontal
 * - Direita: Badge de status da nuvem (Google Drive/Casal), botão de privacidade e acesso a ajustes
 */
export const TopHudHeader: React.FC<TopHudHeaderProps> = ({
  style,
  showMonthPill = true,
  actions,
}) => {
  const router = useRouter();
  const {
    selectedMonth,
    setSelectedMonth,
    isPrivacyMode,
    togglePrivacyMode,
  } = useFinancial();

  const handlePrevMonth = () => {
    void Haptics.selectionAsync();
    const [year, month] = selectedMonth.split('-').map(Number);
    const date = new Date(year, month - 2, 1);
    const newYear = date.getFullYear();
    const newMonth = String(date.getMonth() + 1).padStart(2, '0');
    setSelectedMonth(`${newYear}-${newMonth}`);
  };

  const handleNextMonth = () => {
    void Haptics.selectionAsync();
    const [year, month] = selectedMonth.split('-').map(Number);
    const date = new Date(year, month, 1);
    const newYear = date.getFullYear();
    const newMonth = String(date.getMonth() + 1).padStart(2, '0');
    setSelectedMonth(`${newYear}-${newMonth}`);
  };

  const panGesture = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-15, 15])
    .onEnd((e) => {
      'worklet';
      if (e.translationX > 40) {
        runOnJS(handlePrevMonth)();
      } else if (e.translationX < -40) {
        runOnJS(handleNextMonth)();
      }
    });

  const handleSettingsPress = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push('/settings');
  };

  const handlePrivacyToggle = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    togglePrivacyMode();
  };

  return (
    <View style={[styles.container, style]}>
      {/* Lado esquerdo: logo + seletor de mês */}
      <View style={styles.leftRow}>
        <TouchableOpacity
          onPress={() => router.push('/settings')}
          activeOpacity={0.8}
          style={styles.logoTouch}
          hitSlop={8}
          accessibilityLabel="Pão Duro: abrir ajustes"
        >
          <AppLogo size={28} />
        </TouchableOpacity>

        {showMonthPill ? (
          <GestureDetector gesture={panGesture}>
            <View style={styles.monthPillContainer}>
              <TouchableOpacity
                style={styles.pillArrow}
                onPress={handlePrevMonth}
                hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
                accessibilityLabel="Mês anterior"
              >
                <Ionicons
                  name="chevron-back"
                  size={14}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>

              <View style={styles.pillTextWrapper}>
                <Text style={styles.pillMonthText}>
                  {formatPillMonth(selectedMonth)}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.pillArrow}
                onPress={handleNextMonth}
                hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
                accessibilityLabel="Próximo mês"
              >
                <Ionicons
                  name="chevron-forward"
                  size={14}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            </View>
          </GestureDetector>
        ) : null}
      </View>

      {/* Lado Direito: Ações Rápidas (Nuvem, Privacidade, Ajustes) */}
      <View style={styles.rightRow}>
        {/* Badge da Nuvem / Sincronização */}
        <TouchableOpacity
          style={styles.hudActionBtn}
          onPress={handleSettingsPress}
          hitSlop={6}
          activeOpacity={0.7}
          accessibilityLabel="Status de Sincronização e Backup"
        >
          <Ionicons
            name="cloud-done-outline"
            size={18}
            color={colors.primary}
          />
          <View style={styles.cloudOnlineDot} />
        </TouchableOpacity>

        {/* Alternância de Privacidade */}
        <TouchableOpacity
          style={styles.hudActionBtn}
          onPress={handlePrivacyToggle}
          hitSlop={6}
          activeOpacity={0.7}
          accessibilityLabel={
            isPrivacyMode ? 'Mostrar valores' : 'Ocultar valores'
          }
        >
          <Ionicons
            name={isPrivacyMode ? 'eye-off-outline' : 'eye-outline'}
            size={18}
            color={isPrivacyMode ? colors.primary : colors.textSecondary}
          />
        </TouchableOpacity>

        {/* Ferramentas e Ajustes */}
        <TouchableOpacity
          style={styles.hudActionBtn}
          onPress={handleSettingsPress}
          hitSlop={6}
          activeOpacity={0.7}
          accessibilityLabel="Configurações e Ajustes"
        >
          <Ionicons
            name="settings-outline"
            size={18}
            color={colors.textSecondary}
          />
        </TouchableOpacity>
        {actions}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 6 : 2,
    paddingBottom: 8,
    backgroundColor: colors.background,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoTouch: {
    padding: 2,
  },
  monthPillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.borderGlass,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  pillArrow: {
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillTextWrapper: {
    paddingHorizontal: 8,
  },
  pillMonthText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hudActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderColor: colors.borderGlass,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cloudOnlineDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
});

export default TopHudHeader;
