import * as DocumentPicker from 'expo-document-picker';
import type { SaveResult, TextFile } from './fileTransfer';

export type { SaveResult, TextFile } from './fileTransfer';

/** iPhone e iPad (o iPad se apresenta como Mac, mas tem toque). */
const isAppleTouch = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const toFile = ({ name, content, mimeType }: TextFile) => new File([content], name, { type: mimeType });

function download(file: File): SaveResult {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // O navegador ainda lê o endereço depois do clique
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { how: 'download', name: file.name };
}

/** Folha de compartilhar do navegador; onde ela não aceita o arquivo, baixa. */
async function share(file: File, title: string): Promise<SaveResult | null> {
  if (!navigator.canShare?.({ files: [file] })) return download(file);
  try {
    await navigator.share({ files: [file], title });
    return { how: 'shared' };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    // O navegador só deixa compartilhar logo depois do toque; se demorou, o arquivo ainda sai
    return download(file);
  }
}

/**
 * Baixa o arquivo. No iPhone, um app da Tela de Início abre o download numa página sem volta:
 * lá, o compartilhar oferece "Salvar em Arquivos".
 */
export async function saveTextFile(file: TextFile, dialogTitle: string): Promise<SaveResult | null> {
  return isAppleTouch() ? share(toFile(file), dialogTitle) : download(toFile(file));
}

export async function shareTextFile(file: TextFile, dialogTitle: string): Promise<SaveResult | null> {
  return share(toFile(file), dialogTitle);
}

export async function pickTextFile(type: string[] = ['*/*']): Promise<{ name: string; content: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({ type, base64: false });
  const picked = result.canceled ? undefined : result.assets?.[0]?.file;
  return picked ? { name: picked.name, content: await picked.text() } : null;
}
