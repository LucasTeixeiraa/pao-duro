/**
 * Serviço local-first de armazenamento de comprovantes / recibos no aparelho.
 * Usa a API OOP do expo-file-system (Expo SDK 58).
 */

import { Directory, File, Paths } from 'expo-file-system';

const RECEIPTS_DIR_NAME = 'receipts';

function getReceiptsDirectory(): Directory {
  const dir = new Directory(Paths.document, RECEIPTS_DIR_NAME);
  if (!dir.exists) {
    dir.create({ idempotent: true, intermediates: true });
  }
  return dir;
}

/**
 * Copia uma foto capturada pela câmera ou selecionada da galeria
 * para a pasta persistente de documentos do aplicativo.
 */
export async function saveReceiptLocally(sourceUri: string): Promise<string> {
  if (!sourceUri) return '';

  const dir = getReceiptsDirectory();
  // Se já estiver dentro do diretório persistente de comprovantes, mantém
  if (sourceUri.startsWith(dir.uri)) {
    return sourceUri;
  }

  const extMatch = sourceUri.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
  const fileName = `recibo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;

  const sourceFile = new File(sourceUri);
  const destFile = new File(dir, fileName);
  await sourceFile.copy(destFile);

  return destFile.uri;
}

/**
 * Remove um arquivo de comprovante local caso a transação ou anexo seja removido.
 */
export function deleteLocalReceipt(receiptUri?: string): void {
  if (!receiptUri) return;
  try {
    const dir = getReceiptsDirectory();
    if (!receiptUri.startsWith(dir.uri)) return;
    const file = new File(receiptUri);
    if (file.exists) {
      file.delete();
    }
  } catch (err) {
    console.warn('[Receipts] Não foi possível excluir comprovante local:', err);
  }
}
