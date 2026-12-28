/**
 * Ponte JS dos widgets da tela inicial (só Android). Fora do Android, ou num
 * build sem o módulo (Expo Go), tudo vira no-op.
 */
import { requireOptionalNativeModule } from 'expo';

export type WidgetKind = 'today' | 'launch' | 'bills' | 'house';

interface HomeWidgetsNative {
  update(snapshot: string): void;
  canPin(): boolean;
  pin(kind: WidgetKind): boolean;
  placed(): Record<WidgetKind, number>;
}

const native = requireOptionalNativeModule<HomeWidgetsNative>('HomeWidgets');

export const areWidgetsAvailable = native != null;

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

/** Quantos de cada tipo já estão na tela inicial. */
export function placedWidgets(): Partial<Record<WidgetKind, number>> {
  return native?.placed() ?? {};
}
