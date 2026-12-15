import { useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { addShareListener, takeShared } from '../../modules/receipt-import';
import { readReceiptIntoLaunch } from './receiptReader';

/**
 * Comprovante compartilhado com o app (de outro app, da galeria ou de um PDF):
 * lê o texto no aparelho e abre o Lançar preenchido. Nunca salva sozinho.
 */
export function useSharedReceipt(): void {
  const router = useRouter();

  const handle = useCallback(async () => {
    const payload = takeShared();
    if (!payload) return;
    if (await readReceiptIntoLaunch(payload)) router.navigate('/');
  }, [router]);

  useEffect(() => {
    void handle();
    const sub = addShareListener(() => void handle());
    return () => sub?.remove();
  }, [handle]);
}
