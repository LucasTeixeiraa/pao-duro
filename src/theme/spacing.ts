// Tokens de espaçamento, raio, layout e elevação — Pão Duro

export const spacing = {
  0: 0,
  1: 2,
  2: 4,
  3: 6,
  4: 8,
  5: 10,
  6: 12,
  7: 14,
  8: 16,
  9: 18,
  10: 20,
  12: 24,
  14: 28,
  16: 32,
  20: 40,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 999,
} as const;

// Medidas de layout compartilhadas pelas telas
export const layout = {
  screenPadding: 16, // Margem lateral padrão das telas
  sectionGap: 24, // Distância entre seções
  cardGap: 12, // Distância entre cards de uma mesma seção
  cardPadding: 16,
  touchTarget: 48, // Alvo mínimo de toque (>= 48dp)
  rowMinHeight: 56, // Altura mínima de linha de lista
  headerHeight: 56,
  tabBarHeight: 64, // Altura da barra de abas flutuante
  tabBarOffset: 16, // Distância da barra até a borda inferior
  iconSm: 16,
  iconMd: 20,
  iconLg: 24,
} as const;

// Sombras (iOS) e elevação (Android)
export const elevation = {
  none: {},
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  sheet: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 12,
  },
} as const;

export type Spacing = typeof spacing;
export type Layout = typeof layout;
export type Radius = typeof radius;
