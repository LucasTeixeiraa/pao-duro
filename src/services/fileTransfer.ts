import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { isSaveAsAvailable, saveAs } from '../../modules/save-file';

export interface TextFile {
  name: string;
  content: string;
  mimeType: string;
}

export type SaveResult =
  /** Gravado numa pasta que a pessoa escolheu */
  | { how: 'folder'; name: string }
  /** Baixado pelo navegador */
  | { how: 'download'; name: string }
  /** Entregue ao compartilhar do sistema, que não diz se a pessoa concluiu */
  | { how: 'shared' };

function writeToCache({ name, content }: TextFile): File {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(content);
  return file;
}

async function share(file: File, mimeType: string, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Este celular não permite compartilhar arquivos.');
  await Sharing.shareAsync(file.uri, {
    mimeType,
    dialogTitle,
    ...(mimeType === 'application/json' && { UTI: 'public.json' }),
  });
}

/** Tela "Salvar em" do Android; sem ela, o compartilhar. `null` = a pessoa desistiu. */
export async function saveTextFile(file: TextFile, dialogTitle: string): Promise<SaveResult | null> {
  const cached = writeToCache(file);
  if (!isSaveAsAvailable()) {
    await share(cached, file.mimeType, dialogTitle);
    return { how: 'shared' };
  }
  const name = await saveAs(cached.uri, cached.name, file.mimeType);
  return name === null ? null : { how: 'folder', name };
}

/** Compartilhar do sistema. `null` = a pessoa desistiu (só o navegador sabe dizer). */
export async function shareTextFile(file: TextFile, dialogTitle: string): Promise<SaveResult | null> {
  await share(writeToCache(file), file.mimeType, dialogTitle);
  return { how: 'shared' };
}

/** Abre o seletor de arquivos e lê o escolhido como texto. `null` = a pessoa desistiu. */
export async function pickTextFile(type: string[] = ['*/*']): Promise<{ name: string; content: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({ type, copyToCacheDirectory: true });
  const asset = result.canceled ? undefined : result.assets?.[0];
  if (!asset) return null;
  const content = await FileSystemLegacy.readAsStringAsync(asset.uri, {
    encoding: FileSystemLegacy.EncodingType.UTF8,
  });
  return { name: asset.name, content };
}
