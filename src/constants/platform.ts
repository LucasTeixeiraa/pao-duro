import { Platform } from 'react-native';

/**
 * Versão do navegador. Lá não existem: Google Drive, avisos do banco, voz, câmera, foto de
 * comprovante, bloqueio com digital, lembretes agendados e widgets. Os serviços trocam sozinhos
 * de arquivo (`.web.ts`); use isto só para esconder da interface o que não funcionaria.
 */
export const isWeb = Platform.OS === 'web';
