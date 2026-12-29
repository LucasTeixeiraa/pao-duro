import { Share } from 'react-native';

/** Envia um texto pelo compartilhar do sistema. */
export async function shareText(message: string): Promise<void> {
  await Share.share({ message });
}
