import * as ImagePicker from 'expo-image-picker';
import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { isReceiptImportAvailable } from '../../modules/receipt-import';
import { readReceiptIntoLaunch } from './receiptReader';

/** "Fotografar cupom" no Lançar: câmera → OCR no aparelho → formulário preenchido. */
export function useReceiptCamera() {
  const [reading, setReading] = useState(false);
  const busy = useRef(false);

  const capture = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Sem acesso à câmera', 'Libere a câmera nas configurações do Android para fotografar o cupom.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
      const uri = result.canceled ? null : result.assets[0]?.uri;
      if (!uri) return;
      setReading(true);
      await readReceiptIntoLaunch({ mimeType: 'image/jpeg', uri, text: null });
    } finally {
      setReading(false);
      busy.current = false;
    }
  }, []);

  return { available: isReceiptImportAvailable, reading, capture };
}
