import { normalizeText } from '../utils/text';
import { GDRIVE_CONFIG } from './driveConfig';

/** Arquivo na pasta do app no Drive (o que a API devolve). */
export interface DriveBackupFile {
  id: string;
  name: string;
  /** Gravada na criação: "Backup de <nome>". Arquivos da v2.2.0 não têm */
  description?: string;
  size?: string;
  modifiedTime?: string;
}

const DESCRIPTION_PREFIX = 'Backup de ';

/** Backups na pasta do app, do mais recente ao mais antigo. O arquivo cifrado do casal (.enc) não é backup. */
export function listBackupFiles(files: DriveBackupFile[]): DriveBackupFile[] {
  return files
    .filter((f) => f.name.toLowerCase().endsWith('.json'))
    .sort((a, b) => (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? ''));
}

/** De quem é o backup, para a pessoa escolher quando há mais de um na mesma conta. */
export function backupOwner(file: DriveBackupFile): string | null {
  const owner = file.description?.startsWith(DESCRIPTION_PREFIX)
    ? file.description.slice(DESCRIPTION_PREFIX.length).trim()
    : '';
  return owner || null;
}

export const backupDescription = (profileName: string): string => `${DESCRIPTION_PREFIX}${profileName}`;

/**
 * Onde este aparelho grava o backup. Só sobrescreve o arquivo que ele mesmo criou: dois
 * celulares na mesma conta Google nunca apagam o backup um do outro, mesmo que um tenha sido
 * restaurado a partir do backup do outro.
 */
export function chooseBackupTarget(input: {
  files: DriveBackupFile[];
  knownFileId: string | null;
  profileName: string;
}): { fileId: string } | { name: string } {
  const { files, knownFileId, profileName } = input;
  if (knownFileId && files.some((f) => f.id === knownFileId)) return { fileId: knownFileId };
  const taken = new Set(files.map((f) => f.name));
  if (!taken.has(GDRIVE_CONFIG.BACKUP_FILE_NAME)) return { name: GDRIVE_CONFIG.BACKUP_FILE_NAME };
  const slug = normalizeText(profileName).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'aparelho';
  const base = GDRIVE_CONFIG.BACKUP_FILE_NAME.replace(/\.json$/, '');
  for (let n = 1; ; n++) {
    const name = `${base}-${slug}${n > 1 ? `-${n}` : ''}.json`;
    if (!taken.has(name)) return { name };
  }
}
