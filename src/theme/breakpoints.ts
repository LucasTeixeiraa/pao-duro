import { layout } from './spacing';

/**
 * Classes de largura, iguais em todas as plataformas: valem no navegador, no tablet e na janela
 * dividida. `compact` é o celular em pé, e o layout dele é o de sempre.
 */
export type Breakpoint = 'compact' | 'medium' | 'expanded';

const MEDIUM_MIN = 600;
const EXPANDED_MIN = 1024;

/** Larguras máximas: acima delas as linhas ficam longas demais para ler */
const READING_WIDTH = 720;
const WIDE_WIDTH = 1160;
export const DIALOG_WIDTH = 560;
export const SIDE_NAV_WIDTH = 224;
const TAB_BAR_WIDTH = 520;

export function breakpointFor(width: number): Breakpoint {
  if (width >= EXPANDED_MIN) return 'expanded';
  return width >= MEDIUM_MIN ? 'medium' : 'compact';
}

/** `wide`: tela que se divide em duas colunas no computador. */
export function contentMaxWidth(breakpoint: Breakpoint, wide: boolean): number | undefined {
  if (breakpoint === 'compact') return undefined;
  return wide && breakpoint === 'expanded' ? WIDE_WIDTH : READING_WIDTH;
}

/** Margem lateral da barra de abas flutuante. */
export function tabBarMargin(width: number): number {
  return Math.max(layout.screenPadding, Math.round((width - TAB_BAR_WIDTH) / 2));
}
