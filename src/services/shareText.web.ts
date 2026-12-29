import * as Clipboard from 'expo-clipboard';
import { Alert } from 'react-native';
import type * as Native from './shareText';

/** Folha de compartilhar do navegador; onde ela não existe (a maioria dos computadores), copia. */
export const shareText: typeof Native.shareText = async (message) => {
  if (navigator.share) {
    try {
      await navigator.share({ text: message });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  await Clipboard.setStringAsync(message);
  Alert.alert('Copiado', 'Cole na conversa com a outra pessoa.');
};
