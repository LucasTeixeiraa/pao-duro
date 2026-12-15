import { useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Alert } from 'react-native';
import {
  addShareListener,
  recognizeText,
  SharedPayload,
  takeShared,
} from '../../modules/receipt-import';
import { parseReceipt } from '../domain/receipts/parseReceipt';
import { requestReceiptDraft } from './receiptDraftStore';

async function extractText(payload: SharedPayload): Promise<string> {
  if (payload.mimeType.startsWith('text/')) return payload.text ?? '';
  if (!payload.uri) return payload.text ?? '';
  return recognizeText(payload.uri, payload.mimeType);
}

/**
 * Comprovante compartilhado com o app (de outro app, da galeria ou de um PDF):
 * lê o texto no aparelho e abre o Lançar preenchido. Nunca salva sozinho.
 */
export function useSharedReceipt(): void {
  const router = useRouter();

  const handle = useCallback(async () => {
    const payload = takeShared();
    if (!payload) return;
    try {
      const draft = parseReceipt(await extractText(payload));
      if (!draft) {
        Alert.alert(
          'Não achei o valor',
          'Não encontrei um valor em reais neste comprovante. Lance à mão ou tente uma imagem mais nítida.'
        );
        return;
      }
      requestReceiptDraft(draft);
      router.navigate('/');
    } catch {
      Alert.alert(
        'Não consegui ler o comprovante',
        'Não deu para abrir esse arquivo. Tente compartilhar de novo ou lance à mão.',
      );
    }
  }, [router]);

  useEffect(() => {
    void handle();
    const sub = addShareListener(() => void handle());
    return () => sub?.remove();
  }, [handle]);
}
