/**
 * Ponte JS dos widgets da tela inicial (só Android). Fora do Android, ou num
 * build sem o módulo (Expo Go), tudo vira no-op.
 */
import { requireOptionalNativeModule } from 'expo';

export type WidgetKind =
  | 'today' | 'launch' | 'accounts' | 'month' | 'bills' | 'cards' | 'budgets' | 'vaults' | 'house' | 'panel';
/** Preto (AMOLED), cinza do app, transparente ou as cores do papel de parede (Android 12+) */
export type WidgetBackground = 'app' | 'black' | 'clear' | 'system';

/** Um widget que está na tela inicial. */
export interface PlacedWidget {
  id: number;
  kind: WidgetKind;
  /** Tamanho em dp */
  width: number;
  height: number;
  /** Tem ajuste próprio, em vez de seguir a aparência padrão */
  custom: boolean;
}

interface HomeWidgetsNative {
  hasSystemColors: boolean;
  update(snapshot: string): void;
  canPin(): boolean;
  pin(kind: WidgetKind): boolean;
  placed(): PlacedWidget[];
  configure(id: number): boolean;
  defaultBackground(): WidgetBackground;
  setDefaultBackground(background: WidgetBackground): void;
}

const native = requireOptionalNativeModule<HomeWidgetsNative>('HomeWidgets');

export const areWidgetsAvailable = native != null;
/** "Cores do sistema" só existe do Android 12 em diante. */
export const hasSystemWidgetColors = native?.hasSystemColors ?? false;

/** Guarda o retrato dos próximos dias e redesenha os widgets que estão na tela inicial. */
export function updateWidgets(snapshot: unknown): void {
  native?.update(JSON.stringify(snapshot));
}

/** O launcher aceita adicionar por um botão do app? (Android 8+, quase todos) */
export function canPinWidgets(): boolean {
  return native?.canPin() ?? false;
}

/** Abre a confirmação do Android para pôr o widget na tela inicial. */
export function pinWidget(kind: WidgetKind): boolean {
  return native?.pin(kind) ?? false;
}

/** Os widgets que já estão na tela inicial. */
export function placedWidgets(): PlacedWidget[] {
  return native?.placed() ?? [];
}

/** Abre "Personalizar widget" (fundo, texto, valores, o que mostrar). */
export function configureWidget(id: number): boolean {
  return native?.configure(id) ?? false;
}

export function getDefaultWidgetBackground(): WidgetBackground {
  return native?.defaultBackground() ?? 'app';
}

/** Muda o fundo de todos os widgets que não têm ajuste próprio. */
export function setDefaultWidgetBackground(background: WidgetBackground): void {
  native?.setDefaultBackground(background);
}
