import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Alert } from 'react-native';

/** Gera o PDF do relatório e abre o compartilhar. */
export async function printAndShareReport(html: string): Promise<void> {
  try {
    const { uri } = await Print.printToFileAsync({ html, base64: false });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Compartilhar Relatório financeiro',
        UTI: 'com.adobe.pdf',
      });
    } else {
      Alert.alert('PDF gerado', `O relatório foi salvo em:\n${uri}`, [{ text: 'OK' }]);
    }
  } catch (error) {
    console.error('[Relatório] Erro ao gerar/compartilhar PDF:', error);
    Alert.alert('Erro', 'Não foi possível gerar o relatório PDF. Tente novamente.');
  }
}
