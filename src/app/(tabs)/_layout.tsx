import { useSharedReceipt } from '../../hooks/useSharedReceipt';
import React, { useState } from 'react';
import { ColorValue, GestureResponderEvent, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Tabs } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QuickLaunchSheet } from '../../components/QuickLaunchSheet';
import { isWeb } from '../../constants/platform';
import { FixedLaunchHost } from '../../components/launch/FixedLaunchSheet';
import { SideNav } from '../../components/navigation/SideNav';
import { useForecastAlert } from '../../hooks/useForecastAlert';
import { useMonthlyAutoReport } from '../../hooks/useMonthlyAutoReport';
import { useFirstRunRedirect } from '../../hooks/useFirstRun';
import { useReminderResponses } from '../../hooks/useReminderResponses';
import { useReminderSync } from '../../hooks/useReminderSync';
import { breakpointFor, tabBarMargin } from '../../theme/breakpoints';
import { colors } from '../../theme/colors';
import { elevation, layout, radius } from '../../theme/spacing';
import { typography } from '../../theme/typography';

type MaterialIconName = React.ComponentProps<typeof MaterialIcons>['name'];

interface CentralButtonProps {
  onPress?: (e: GestureResponderEvent) => void;
}

const tabIcon = (name: MaterialIconName) => {
  const TabIcon = ({ color, size }: { color: ColorValue; size: number }) => (
    <MaterialIcons name={name} size={size || layout.iconLg} color={typeof color === 'string' ? color : colors.tabBarInactive} />
  );
  return TabIcon;
};

/**
 * Barra de abas flutuante: Início · Extrato · (+) Lançar · Carteira · Planejar.
 * O botão central abre Lançar; segurando, abre o menu de ações rápidas.
 * No computador vira uma navegação lateral (`SideNav`).
 */
export default function TabLayout() {
  const [quickLaunchVisible, setQuickLaunchVisible] = useState(false);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const sideNav = breakpointFor(width) === 'expanded';
  // App vazio: primeiro uso guiado
  useFirstRunRedirect();
  // Aviso da previsão de fim de mês e relatório mensal automático no Drive
  useForecastAlert();
  useMonthlyAutoReport();
  // Avisos de contas fixas e faturas sempre agendados; tocar no aviso lança a conta
  useReminderSync();
  useReminderResponses();
  // Comprovante compartilhado de outro app abre o Lançar preenchido
  useSharedReceipt();

  return (
    <View style={styles.root}>
      <Tabs
        tabBar={sideNav ? (props) => <SideNav {...props} /> : undefined}
        screenOptions={{
          headerShown: false,
          tabBarPosition: sideNav ? 'left' : 'bottom',
          tabBarLabelPosition: 'below-icon',
          tabBarActiveTintColor: colors.tabBarActive,
          tabBarInactiveTintColor: colors.tabBarInactive,
          tabBarStyle: [
            styles.tabBar,
            { bottom: Math.max(insets.bottom, layout.tabBarOffset), marginHorizontal: tabBarMargin(width) },
          ],
          tabBarLabelStyle: styles.tabLabel,
          tabBarHideOnKeyboard: true,
        }}
      >
        <Tabs.Screen
          name="dashboard"
          options={{
            title: 'Início',
            tabBarAccessibilityLabel: 'Início: saldo e resumo do mês',
            tabBarIcon: tabIcon('home-filled'),
          }}
        />
        <Tabs.Screen
          name="transactions"
          options={{
            title: 'Extrato',
            tabBarAccessibilityLabel: 'Extrato: todos os lançamentos',
            tabBarIcon: tabIcon('receipt-long'),
          }}
        />
        <Tabs.Screen
          name="index"
          options={{
            title: 'Lançar',
            tabBarButton: (props: CentralButtonProps) => (
              <Pressable
                onPress={(e) => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  props.onPress?.(e);
                }}
                onLongPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                  setQuickLaunchVisible(true);
                }}
                delayLongPress={300}
                style={styles.centralTouchable}
                accessibilityRole="button"
                accessibilityLabel="Lançar"
                accessibilityHint="Toque para registrar um lançamento. Segure para ações rápidas."
              >
                <View style={styles.centralButton}>
                  <MaterialIcons name="add" size={28} color={colors.onPrimary} />
                </View>
              </Pressable>
            ),
          }}
        />
        <Tabs.Screen
          name="cards"
          options={{
            title: 'Carteira',
            tabBarAccessibilityLabel: 'Carteira: contas, caixinhas e cartões',
            tabBarIcon: tabIcon('account-balance-wallet'),
          }}
        />
        <Tabs.Screen
          name="goals"
          options={{
            title: 'Planejar',
            tabBarAccessibilityLabel: 'Planejar: tetos de gastos e metas',
            tabBarIcon: tabIcon('flag'),
          }}
        />
      </Tabs>

      <QuickLaunchSheet
        visible={quickLaunchVisible}
        onClose={() => setQuickLaunchVisible(false)}
      />
      <FixedLaunchHost />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  tabBar: {
    position: 'absolute',
    height: layout.tabBarHeight,
    // O navegador corta o que passa da altura do item; sem a folga, o rótulo cabe inteiro
    paddingTop: isWeb ? 0 : 6,
    paddingBottom: isWeb ? 0 : 6,
    borderRadius: radius['2xl'],
    borderWidth: 1,
    borderTopWidth: 1,
    borderColor: colors.tabBarBorder,
    backgroundColor: colors.tabBarBackground,
    ...elevation.sheet,
  },
  tabLabel: {
    fontSize: typography.size.xs,
    fontWeight: typography.weight.bold,
    marginTop: 2,
  },
  centralTouchable: {
    flex: 1,
    top: -14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centralButton: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderWidth: 3,
    borderColor: colors.tabBarBackground,
    ...elevation.card,
  },
});
