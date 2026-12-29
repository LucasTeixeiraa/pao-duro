import type { GoogleAuth as NativeGoogleAuth } from './googleAuth';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

/** A versão web não usa o Google Drive: o backup é só em arquivo. */
export const describeGoogleAuthError = (): string => 'O Google Drive não está disponível na versão web.';

export const GoogleAuth: typeof NativeGoogleAuth = {
  getConnectedEmail: () => null,
  restoreSession: async () => null,
  signIn: async () => null,
  getAccessToken: async () => null,
  signOut: async () => {},
};
