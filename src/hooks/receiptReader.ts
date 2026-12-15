import { Alert } from 'react-native';
import { recognizeText, SharedPayload } from '../../modules/receipt-import';
import { parseReceipt } from '../domain/receipts/parseReceipt';
import { requestReceiptDraft } from './receiptDraftStore';

async function extractText(payload: SharedPayload): Promise<string> {
  if (payload.mimeType.startsWith('text/')) return payload.text ?? '';
  if (!payload.uri) return payload.text ?? '';
  return recognizeText(payload.uri, payload.mimeType);
}

/**
 * Lê um comprovante (imagem, PDF ou texto) no aparelho e entrega o rascunho ao
 * Lançar. Devolve true se achou um valor. Nunca salva sozinho.
 */
export async function readReceiptIntoLaunch(payload: SharedPayload): Promise<boolean> {
  try {
    const draft = parseReceipt(await extractText(payload));
    if (!draft) {
      Alert.alert(
        'Não achei o valor',
        'Não encontrei um valor em reais neste comprovante. Lance à mão ou tente uma imagem mais nítida.',
      );
      return false;
    }
    requestReceiptDraft(draft);
    return true;
  } catch {
    Alert.alert(
      'Não consegui ler o comprovante',
      'Não deu para abrir esse arquivo. Tente de novo ou lance à mão.',
    );
    return false;
  }
}
