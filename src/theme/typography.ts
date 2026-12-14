// Tokens de tipografia — Pão Duro
// Font sizes, weights, tracking (letter-spacing), line heights, and tabular numbers

export const typography = {
  // Font sizes (in dp / pt)
  size: {
    xs: 10,
    sm: 12,
    base: 14,
    md: 15,
    lg: 17,
    xl: 20,
    '2xl': 24,
    '3xl': 28,
    '4xl': 34,
  },

  // Font weights — React Native requires string literals for fontWeight
  weight: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
    extrabold: '800' as const,
  },

  // Letter spacing
  tracking: {
    tight: -0.5,
    normal: 0,
    wide: 0.5,
    wider: 1,
  },

  // Line heights
  leading: {
    tight: 16,
    normal: 20,
    relaxed: 24,
    loose: 28,
  },

  // Tabular Numbers — Essencial para alinhamento vertical perfeito de valores monetários e percentuais
  tabular: {
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },

  // Presets de valores financeiros com alinhamento tabular
  monetary: {
    hero: {
      fontSize: 34,
      fontWeight: '800' as const,
      letterSpacing: -0.5,
      fontVariant: ['tabular-nums'] as ('tabular-nums')[],
    },
    title: {
      fontSize: 24,
      fontWeight: '700' as const,
      letterSpacing: -0.3,
      fontVariant: ['tabular-nums'] as ('tabular-nums')[],
    },
    subtitle: {
      fontSize: 18,
      fontWeight: '600' as const,
      fontVariant: ['tabular-nums'] as ('tabular-nums')[],
    },
    body: {
      fontSize: 15,
      fontWeight: '600' as const,
      fontVariant: ['tabular-nums'] as ('tabular-nums')[],
    },
    caption: {
      fontSize: 12,
      fontWeight: '500' as const,
      fontVariant: ['tabular-nums'] as ('tabular-nums')[],
    },
  },

  // Presets de texto para títulos, corpo e rótulos (usar nos componentes base e nas telas novas)
  text: {
    screenTitle: { fontSize: 24, fontWeight: '700' as const, letterSpacing: -0.3, lineHeight: 30 },
    sectionTitle: { fontSize: 17, fontWeight: '700' as const, letterSpacing: -0.2, lineHeight: 22 },
    cardTitle: { fontSize: 15, fontWeight: '600' as const, lineHeight: 20 },
    body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
    bodyStrong: { fontSize: 14, fontWeight: '600' as const, lineHeight: 20 },
    caption: { fontSize: 12, fontWeight: '500' as const, lineHeight: 16 },
    overline: {
      fontSize: 11,
      fontWeight: '700' as const,
      letterSpacing: 1,
      lineHeight: 14,
      textTransform: 'uppercase' as const,
    },
  },

  percentage: {
    badge: {
      fontSize: 12,
      fontWeight: '600' as const,
      fontVariant: ['tabular-nums'] as ('tabular-nums')[],
    },
    body: {
      fontSize: 14,
      fontWeight: '600' as const,
      fontVariant: ['tabular-nums'] as ('tabular-nums')[],
    },
  },
};

export const tabularNums = typography.tabular;

export type Typography = typeof typography;
