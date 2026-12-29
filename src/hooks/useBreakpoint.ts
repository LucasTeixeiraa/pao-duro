import { useWindowDimensions } from 'react-native';
import { Breakpoint, breakpointFor } from '../theme/breakpoints';

/** Classe de largura da janela; muda ao girar o aparelho ou redimensionar. */
export function useBreakpoint(): Breakpoint {
  return breakpointFor(useWindowDimensions().width);
}
