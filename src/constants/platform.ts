import { Platform } from 'react-native';

/**
 * Versão do navegador. Lá não existem: Google Drive, avisos do banco, voz, câmera, foto de
 * comprovante, bloqueio com digital, lembretes agendados e widgets. Os serviços trocam sozinhos
 * de arquivo (`.web.ts`); use isto só para esconder da interface o que não funcionaria.
 */
export const isWeb = Platform.OS === 'web';

/**
 * Computador: mouse e teclado de verdade. No celular, o Enter do teclado virtual só fecha o
 * teclado, e salvar com ele seria uma surpresa.
 */
export const hasPhysicalKeyboard =
  isWeb && typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
