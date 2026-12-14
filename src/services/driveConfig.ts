/** Constantes do Google Drive, sem dependência nativa (o sync do casal e os testes importam daqui). */
export const GDRIVE_CONFIG = {
  FOLDER_NAME: 'Pão Duro Backups',
  BACKUP_FILE_NAME: 'pao-duro-backup-latest.json',
  // Escopo estrito e restrito: acessa apenas arquivos criados pelo app
  SCOPE: 'https://www.googleapis.com/auth/drive.file',
  DRIVE_API_BASE: 'https://www.googleapis.com/drive/v3',
  UPLOAD_API_BASE: 'https://www.googleapis.com/upload/drive/v3',
};
