export const colors = {
  // Paleta Pão Duro — Obsidiana OLED, Esmeralda (ação) e Âmbar (marca)
  background: '#07090E', // Preto OLED profundo
  surface: '#11151F', // Superfície de cards primários
  surfaceElevated: '#171C29', // Modais, inputs e pílulas ativas
  surfaceSubtle: '#151B27',
  borderGlass: '#1E2638', // Borda superior translúcida de 1px nos cards
  border: '#1E2638',
  borderLight: '#2A364E',

  primary: '#10B981', // Esmeralda Vibrante — Receitas, Saldo Positivo e Ações Primárias
  primaryLight: '#34D399',
  primaryDark: '#059669',
  primarySoft: 'rgba(16, 185, 129, 0.15)',

  secondary: '#06B6D4', // Ciano — Destaques, Transferências e Conectividade
  secondaryLight: '#38BDF8',
  secondaryDark: '#0891B2',
  secondarySoft: 'rgba(6, 182, 212, 0.15)',

  brand: '#F59E0B', // Âmbar "casca de pão" — logo e identidade (não usar para ações)
  brandLight: '#FBBF24',
  brandDark: '#D97706',
  brandCrumb: '#FDE68A', // Miolo do pão no logo
  brandSoft: 'rgba(245, 158, 11, 0.16)',

  income: '#10B981', // Esmeralda Vibrante
  incomeLight: '#34D399',
  incomeDark: '#059669',
  incomeSoft: 'rgba(16, 185, 129, 0.16)',

  danger: '#F43F5E', // Coral — Despesas, Alertas Críticos e Exclusão
  expense: '#F43F5E',
  expenseLight: '#FB7185',
  expenseDark: '#E11D48',
  expenseSoft: 'rgba(244, 63, 94, 0.16)',
  dangerSoft: 'rgba(244, 63, 94, 0.16)',

  warning: '#FBBF24', // Avisos não críticos (teto próximo, fatura a vencer)
  warningSoft: 'rgba(251, 191, 36, 0.16)',
  info: '#38BDF8',
  infoSoft: 'rgba(56, 189, 248, 0.16)',

  couple: '#8B5CF6', // Violeta Real — Exclusivo para Gastos em Comum e Espaço a Dois
  coupleLight: '#A78BFA',
  coupleDark: '#7C3AED',
  coupleSoft: 'rgba(139, 92, 246, 0.16)',

  vault: '#F59E0B', // Âmbar Dourado — Exclusivo para Caixinhas, Cofrinhos e Rendimentos
  vaultLight: '#FBBF24',
  vaultDark: '#D97706',
  vaultSoft: 'rgba(245, 158, 11, 0.16)',

  accentBlue: '#38BDF8',
  accentPurple: '#8B5CF6',
  accentOrange: '#F97316',
  accentYellow: '#FBBF24',
  accentRed: '#F43F5E',
  accentEmerald: '#10B981',
  accentCyan: '#06B6D4',

  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textInverse: '#07090E',
  textDisabled: '#475569',
  onPrimary: '#04130D', // Texto/ícone sobre a esmeralda: branco ali tem contraste de só 2,5:1
  onAccent: '#FFFFFF', // Texto/ícone sobre os outros fundos coloridos (danger, couple…)

  // QR Code: precisa de escuro no claro, mesmo no tema OLED
  qrDark: '#000000',
  qrLight: '#FFFFFF',

  // Sobreposições e utilitários translúcidos
  transparent: 'transparent',
  overlay: 'rgba(0, 0, 0, 0.72)', // Fundo de modais e folhas
  overlayLight: 'rgba(0, 0, 0, 0.4)',
  pressed: 'rgba(255, 255, 255, 0.06)', // Realce de toque sobre superfícies
  hairline: 'rgba(255, 255, 255, 0.08)', // Divisores sutis dentro de cards
  shadow: '#000000',

  tabBarBackground: '#11151F',
  tabBarBorder: '#1E2638',
  tabBarActive: '#10B981',
  tabBarInactive: '#64748B',

  categories: {
    housing: '#6366F1',
    food: '#F59E0B',
    transport: '#06B6D4',
    shopping: '#EC4899',
    utilities: '#8B5CF6',
    entertainment: '#10B981',
    health: '#F43F5E',
    other: '#64748B',
  },

  /** Azul da marca Google: só no botão "Entrar com o Google" do backup. */
  googleBlue: '#4285F4',
} as const;

/** Cores extras oferecidas na paleta de categorias. */
export const categorySwatchExtras = ['#34D399', '#EAB308', '#14B8A6', '#A855F7'] as const;

/** Cores que o usuário pode escolher para contas, caixinhas e cartões. */
export const swatches = [
  colors.couple,
  colors.secondary,
  colors.vault,
  colors.danger,
  colors.primary,
  colors.accentBlue,
  colors.categories.shopping,
  colors.categories.other,
] as const;

export type ColorTheme = typeof colors;

/**
 * Aplica transparência a uma cor hexadecimal (#RGB ou #RRGGBB).
 * Use para cores dinâmicas (categoria, conta, cartão) em vez de escrever rgba() nas telas.
 * Ex.: withAlpha(category.color, 0.16)
 */
export function withAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6);
  const value = parseInt(full, 16);
  if (full.length !== 6 || Number.isNaN(value)) return hex;
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${a})`;
}
