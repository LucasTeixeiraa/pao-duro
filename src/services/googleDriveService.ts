import { SQLiteDatabase } from 'expo-sqlite';
import { AppSettingsRepository } from '../db/repositories/AppSettingsRepository';
import { GoogleAuth } from './googleAuth';
import { GDRIVE_CONFIG } from './driveConfig';
export { GDRIVE_CONFIG };

export interface CloudBackupMetadata {
  lastBackupDate: string | null; // ISO timestamp
  lastBackupSizeBytes: number | null;
  fileId: string | null;
  folderId: string | null;
  /** E-mail da conta Google conectada (null = desconectado) */
  connectedEmail: string | null;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
}

/**
 * Formata bytes em KB ou MB com 2 casas decimais.
 * Exemplo: 1520432 -> "1,45 MB", 45000 -> "43,95 KB"
 */
export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0 || !Number.isFinite(bytes)) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MB`;
}

export const GoogleDriveService = {
  /**
   * Obtém metadados do último backup em nuvem salvos em app_settings.
   */
  async getCloudBackupMetadata(db: SQLiteDatabase): Promise<CloudBackupMetadata> {
    const [date, sizeStr, fileId, folderId, connectedEmail] = await Promise.all([
      AppSettingsRepository.get(db, 'last_cloud_backup_date'),
      AppSettingsRepository.get(db, 'last_cloud_backup_size_bytes'),
      AppSettingsRepository.get(db, 'last_cloud_backup_file_id'),
      AppSettingsRepository.get(db, 'gdrive_folder_id'),
      GoogleAuth.restoreSession(),
    ]);

    return {
      lastBackupDate: date,
      lastBackupSizeBytes: sizeStr ? parseInt(sizeStr, 10) : null,
      fileId,
      folderId,
      connectedEmail,
    };
  },

  /**
   * Token de acesso válido da conta Google conectada (login nativo, renovado
   * automaticamente), ou null sem conta. Nada é gravado no banco.
   * `db` mantido por compatibilidade com quem chama.
   */
  async getAccessToken(_db?: SQLiteDatabase): Promise<string | null> {
    return GoogleAuth.getAccessToken();
  },

  /** Desconecta a conta Google (e apaga token legado de versões antigas). */
  async disconnect(db: SQLiteDatabase): Promise<void> {
    await GoogleAuth.signOut();
    await AppSettingsRepository.delete(db, 'gdrive_access_token');
  },

  /**
   * Garante a existência da pasta visível "Pão Duro Backups" na raiz do Drive.
   */
  async ensureBackupFolder(accessToken: string): Promise<string> {
    // 1. Busca se a pasta já existe
    const query = encodeURIComponent(
      `name = '${GDRIVE_CONFIG.FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
    );
    const searchUrl = `${GDRIVE_CONFIG.DRIVE_API_BASE}/files?q=${query}&spaces=drive&fields=files(id,name)`;

    const res = await fetch(searchUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Erro ao buscar pasta no Google Drive (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { files?: DriveFileItem[] };
    if (data.files && data.files.length > 0) {
      return data.files[0].id;
    }

    // 2. Se não existir, cria a pasta visível na raiz
    const createUrl = `${GDRIVE_CONFIG.DRIVE_API_BASE}/files`;
    const createRes = await fetch(createUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: GDRIVE_CONFIG.FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    });

    if (!createRes.ok) {
      const errText = await createRes.text();
      throw new Error(`Erro ao criar pasta no Google Drive (${createRes.status}): ${errText}`);
    }

    const createdFolder = (await createRes.json()) as DriveFileItem;
    return createdFolder.id;
  },

  /**
   * Realiza upload de backup no Google Drive (arquivo textual/JSON estruturado).
   * Atualiza as configurações em app_settings com o tamanho e timestamp.
   */
  async uploadBackup(
    db: SQLiteDatabase,
    accessToken: string,
    jsonContent: string
  ): Promise<{ fileId: string; modifiedTime: string; sizeBytes: number }> {
    // 1. Garante que a pasta existe
    const folderId = await this.ensureBackupFolder(accessToken);
    await AppSettingsRepository.set(db, 'gdrive_folder_id', folderId);

    // 2. Verifica se o arquivo budgetcontrol-backup-latest.json já existe na pasta
    const q = encodeURIComponent(
      `name = '${GDRIVE_CONFIG.BACKUP_FILE_NAME}' and '${folderId}' in parents and trashed = false`
    );
    const searchUrl = `${GDRIVE_CONFIG.DRIVE_API_BASE}/files?q=${q}&fields=files(id,name)`;
    const searchRes = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    let existingFileId: string | null = null;
    if (searchRes.ok) {
      const sData = (await searchRes.json()) as { files?: DriveFileItem[] };
      if (sData.files && sData.files.length > 0) {
        existingFileId = sData.files[0].id;
      }
    }

    // Calcula tamanho real em bytes UTF-8
    const sizeBytes = new TextEncoder().encode(jsonContent).length;

    let fileId: string;
    let modifiedTime: string;

    if (existingFileId) {
      // Atualiza arquivo existente
      const updateUrl = `${GDRIVE_CONFIG.UPLOAD_API_BASE}/files/${existingFileId}?uploadType=media&fields=id,name,size,modifiedTime`;
      const updateRes = await fetch(updateUrl, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: jsonContent,
      });

      if (!updateRes.ok) {
        const errText = await updateRes.text();
        throw new Error(`Erro ao atualizar backup no Drive (${updateRes.status}): ${errText}`);
      }

      const resData = (await updateRes.json()) as DriveFileItem;
      fileId = resData.id;
      modifiedTime = resData.modifiedTime || new Date().toISOString();
    } else {
      // Cria novo arquivo com multipart
      const boundary = 'budgetcontrol_boundary_' + Date.now();
      const metadata = JSON.stringify({
        name: GDRIVE_CONFIG.BACKUP_FILE_NAME,
        parents: [folderId],
        mimeType: 'application/json',
      });

      const delimiter = `\r\n--${boundary}\r\n`;
      const closeDelimiter = `\r\n--${boundary}--`;

      const multipartBody =
        delimiter +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        metadata +
        delimiter +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        jsonContent +
        closeDelimiter;

      const uploadUrl = `${GDRIVE_CONFIG.UPLOAD_API_BASE}/files?uploadType=multipart&fields=id,name,size,modifiedTime`;
      const uploadRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      });

      if (!uploadRes.ok) {
        const errText = await uploadRes.text();
        throw new Error(`Erro ao enviar backup para o Drive (${uploadRes.status}): ${errText}`);
      }

      const resData = (await uploadRes.json()) as DriveFileItem;
      fileId = resData.id;
      modifiedTime = resData.modifiedTime || new Date().toISOString();
    }

    // Salva metadados locais
    await Promise.all([
      AppSettingsRepository.set(db, 'last_cloud_backup_date', modifiedTime),
      AppSettingsRepository.set(db, 'last_cloud_backup_size_bytes', String(sizeBytes)),
      AppSettingsRepository.set(db, 'last_cloud_backup_file_id', fileId),
    ]);

    return { fileId, modifiedTime, sizeBytes };
  },

  /**
   * Envia um arquivo binário (ex.: PDF do relatório) para a pasta visível do app,
   * substituindo o conteúdo se já existir um arquivo com o mesmo nome.
   * `base64Content` é o arquivo em Base64 (como o `expo-print` devolve).
   */
  async uploadBinaryFile(
    db: SQLiteDatabase,
    accessToken: string,
    fileName: string,
    mimeType: string,
    base64Content: string
  ): Promise<{ fileId: string }> {
    const folderId = await this.ensureBackupFolder(accessToken);
    await AppSettingsRepository.set(db, 'gdrive_folder_id', folderId);

    const q = encodeURIComponent(
      `name = '${fileName.replace(/'/g, "\\'")}' and '${folderId}' in parents and trashed = false`
    );
    const searchRes = await fetch(`${GDRIVE_CONFIG.DRIVE_API_BASE}/files?q=${q}&fields=files(id)`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!searchRes.ok) {
      throw new Error(`Erro ao consultar o Drive (${searchRes.status})`);
    }
    const existing = ((await searchRes.json()) as { files?: { id: string }[] }).files?.[0]?.id;

    // Multipart com a parte do arquivo em Base64 (aceito pela API de upload do Drive)
    const boundary = 'paoduro_file_' + Date.now();
    const metadata = JSON.stringify(
      existing ? { name: fileName, mimeType } : { name: fileName, mimeType, parents: [folderId] }
    );
    const body =
      `\r\n--${boundary}\r\n` +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      metadata +
      `\r\n--${boundary}\r\n` +
      `Content-Type: ${mimeType}\r\n` +
      'Content-Transfer-Encoding: base64\r\n\r\n' +
      base64Content +
      `\r\n--${boundary}--`;

    const url = existing
      ? `${GDRIVE_CONFIG.UPLOAD_API_BASE}/files/${existing}?uploadType=multipart&fields=id`
      : `${GDRIVE_CONFIG.UPLOAD_API_BASE}/files?uploadType=multipart&fields=id`;
    const res = await fetch(url, {
      method: existing ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Erro ao enviar ${fileName} para o Drive (${res.status}): ${errText}`);
    }
    const data = (await res.json()) as { id: string };
    return { fileId: data.id };
  },

  /**
   * Baixa o conteúdo do backup mais recente no Google Drive.
   */
  async downloadLatestBackup(
    db: SQLiteDatabase,
    accessToken: string
  ): Promise<{ content: string; fileId: string; modifiedTime?: string }> {
    const folderId = await this.ensureBackupFolder(accessToken);
    const q = encodeURIComponent(
      `'${folderId}' in parents and trashed = false and (name = '${GDRIVE_CONFIG.BACKUP_FILE_NAME}' or mimeType = 'application/json')`
    );
    const listUrl = `${GDRIVE_CONFIG.DRIVE_API_BASE}/files?q=${q}&orderBy=modifiedTime desc&fields=files(id,name,size,modifiedTime)&pageSize=1`;

    const listRes = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!listRes.ok) {
      const errText = await listRes.text();
      throw new Error(`Erro ao consultar arquivos no Drive (${listRes.status}): ${errText}`);
    }

    const listData = (await listRes.json()) as { files?: DriveFileItem[] };
    if (!listData.files || listData.files.length === 0) {
      throw new Error('Nenhum arquivo de backup encontrado na pasta "Pão Duro Backups".');
    }

    const file = listData.files[0];
    const downloadUrl = `${GDRIVE_CONFIG.DRIVE_API_BASE}/files/${file.id}?alt=media`;

    const downloadRes = await fetch(downloadUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!downloadRes.ok) {
      const errText = await downloadRes.text();
      throw new Error(`Erro ao baixar arquivo do Drive (${downloadRes.status}): ${errText}`);
    }

    const content = await downloadRes.text();

    // Validação estrita de schema antes de permitir toque no SQLite (Zero Backdoor Policy)
    try {
      const parsed = JSON.parse(content);
      if (!parsed || !Array.isArray(parsed.categories) || !Array.isArray(parsed.transactions)) {
        throw new Error('O conteúdo baixado não possui o formato de backup válido.');
      }
    } catch {
      throw new Error('Arquivo de backup corrompido ou formato JSON inválido.');
    }

    return {
      content,
      fileId: file.id,
      modifiedTime: file.modifiedTime,
    };
  },
};
