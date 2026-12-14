import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';

/**
 * Login Google nativo para o Drive (escopo restrito `drive.file`: o app só vê os
 * arquivos que ele mesmo criou). A sessão fica com o Google Play Services: nada de
 * token no banco nem no backup. `getAccessToken` sempre devolve um token válido
 * (renova sozinho) ou null quando ninguém está conectado.
 *
 * Requer no Google Cloud um cliente OAuth "Android" com o pacote
 * de `app.json` (`android.package`) e o SHA-1 da chave de assinatura (EAS).
 * `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` é opcional (só para idToken).
 */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

let configured = false;

function ensureConfigured(): void {
  if (configured) return;
  GoogleSignin.configure({
    scopes: [DRIVE_SCOPE],
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || undefined,
    offlineAccess: false,
  });
  configured = true;
}

/** Mensagem amigável para falhas do login Google. */
export function describeGoogleAuthError(err: unknown): string {
  if (isErrorWithCode(err)) {
    switch (err.code) {
      case statusCodes.IN_PROGRESS:
        return 'Já existe um login em andamento.';
      case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
        return 'O Google Play Services não está disponível ou precisa ser atualizado.';
      default:
        // DEVELOPER_ERROR (código 10): cliente OAuth Android/SHA-1 não cadastrado
        if (String(err.code) === '10' || /DEVELOPER_ERROR/i.test(String(err.message))) {
          return 'Login Google não configurado para este app (cliente OAuth Android/SHA-1 ausente no Google Cloud).';
        }
        return err.message || 'Não foi possível entrar com o Google.';
    }
  }
  return err instanceof Error ? err.message : 'Não foi possível entrar com o Google.';
}

export const GoogleAuth = {
  /** E-mail da conta conectada (após restaurar a sessão), ou null. */
  getConnectedEmail(): string | null {
    ensureConfigured();
    return GoogleSignin.getCurrentUser()?.user.email ?? null;
  },

  /** Recupera a sessão salva sem abrir tela. Devolve o e-mail ou null. */
  async restoreSession(): Promise<string | null> {
    ensureConfigured();
    const current = GoogleSignin.getCurrentUser();
    if (current) return current.user.email;
    if (!GoogleSignin.hasPreviousSignIn()) return null;
    try {
      const res = await GoogleSignin.signInSilently();
      return res.type === 'success' ? res.data.user.email : null;
    } catch {
      return null;
    }
  },

  /** Abre o login do Google pedindo acesso ao Drive. Null = usuário cancelou. */
  async signIn(): Promise<string | null> {
    ensureConfigured();
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return null;
    // Conta já conectada antes sem o escopo do Drive: pede só o que falta
    if (!res.data.scopes?.includes(DRIVE_SCOPE)) {
      const added = await GoogleSignin.addScopes({ scopes: [DRIVE_SCOPE] });
      if (!added || !isSuccessResponse(added)) return null;
    }
    return res.data.user.email;
  },

  /** Token de acesso válido para a API do Drive, ou null sem conta conectada. */
  async getAccessToken(): Promise<string | null> {
    const email = await GoogleAuth.restoreSession();
    if (!email) return null;
    const { accessToken } = await GoogleSignin.getTokens();
    // Android guarda o último token em cache mesmo vencido: limpa e pede um novo
    await GoogleSignin.clearCachedAccessToken(accessToken);
    const fresh = await GoogleSignin.getTokens();
    return fresh.accessToken;
  },

  async signOut(): Promise<void> {
    ensureConfigured();
    try {
      await GoogleSignin.signOut();
    } catch {
      // já desconectado
    }
  },
};
