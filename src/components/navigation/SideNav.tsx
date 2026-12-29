import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Tabs } from 'expo-router';
import { SIDE_NAV_WIDTH } from '../../theme/breakpoints';
import { colors } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { AppLogo, Button } from '../ui';

type TabBarRenderer = NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>;
type SideNavProps = Parameters<TabBarRenderer>[0];
type IconName = React.ComponentProps<typeof MaterialIcons>['name'];

/** Rota do Lançar: vira o botão de destaque, como o + da barra de baixo */
const LAUNCH_ROUTE = 'index';

const ICONS: Record<string, IconName> = {
  dashboard: 'home-filled',
  transactions: 'receipt-long',
  cards: 'account-balance-wallet',
  goals: 'flag',
};

/** Navegação lateral do computador, no lugar da barra de abas flutuante. */
export const SideNav: React.FC<SideNavProps> = ({ state, descriptors, emitter, navigateToTab }) => {
  const go = (index: number) => {
    const route = state.routes[index];
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (state.index !== index && !event.defaultPrevented) navigateToTab(route.key);
  };
  const launchIndex = state.routes.findIndex((r) => r.name === LAUNCH_ROUTE);

  return (
    <View style={styles.nav} role="navigation" aria-label="Seções do app">
      <View style={styles.brand}>
        <AppLogo size={32} showWordmark />
      </View>
      <Button label="Lançar" icon="add" fullWidth onPress={() => go(launchIndex)} />
      <View style={styles.items}>
        {state.routes.map((route, index) => {
          if (index === launchIndex) return null;
          const active = state.index === index;
          return (
            <Pressable
              key={route.key}
              onPress={() => go(index)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.item, active && styles.itemActive]}
            >
              <MaterialIcons
                name={ICONS[route.name]}
                size={layout.iconMd}
                color={active ? colors.tabBarActive : colors.tabBarInactive}
              />
              <Text style={[styles.label, active && styles.labelActive]}>{descriptors[route.key].options.title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  nav: {
    width: SIDE_NAV_WIDTH,
    paddingHorizontal: spacing[8],
    paddingVertical: spacing[10],
    gap: spacing[10],
    borderRightWidth: 1,
    borderRightColor: colors.tabBarBorder,
    backgroundColor: colors.tabBarBackground,
  },
  brand: { paddingHorizontal: spacing[4] },
  items: { gap: spacing[2] },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing[6],
    borderRadius: radius.md,
  },
  itemActive: { backgroundColor: colors.primarySoft },
  label: { ...typography.text.bodyStrong, color: colors.textSecondary },
  labelActive: { color: colors.tabBarActive },
});
