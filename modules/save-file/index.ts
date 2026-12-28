/**
 * Ponte JS do "Salvar em" do sistema (só Android). Fora do Android, ou num build
 * sem o módulo, fica indisponível e quem chama oferece o compartilhar.
 */
import { requireOptionalNativeModule } from 'expo';

interface SaveFileNative {
  saveAs(sourceUri: string, name: string, mimeType: string): Promise<string | null>;
}

const native = requireOptionalNativeModule<SaveFileNative>('SaveFile');

export const isSaveAsAvailable = (): boolean => native !== null;

/**
 * Abre a tela "Salvar em" do Android e copia o arquivo para o lugar escolhido.
 * Devolve o nome com que ficou salvo, ou null se a pessoa desistiu.
 */
export function saveAs(sourceUri: string, name: string, mimeType: string): Promise<string | null> {
  if (!native) return Promise.reject(new Error('Salvar no celular não está disponível neste build'));
  return native.saveAs(sourceUri, name, mimeType);
}
