/** Como instalar a versão web no aparelho. */
export type InstallWay =
  /** Já está aberta como app */
  | 'installed'
  /** O navegador mostra o próprio convite */
  | 'prompt'
  /** iPhone e iPad: só pelo Compartilhar */
  | 'apple'
  /** Navegador de dentro de outro app (Instagram, Facebook…): não instala */
  | 'inside-app'
  /** Pelo menu do navegador, quando ele tem */
  | 'menu';

export interface WebAppState {
  install: InstallWay;
  /** O navegador prometeu não apagar os dados sozinho; `null` = ainda não respondeu */
  protected: boolean | null;
  /** Uma versão nova já foi baixada e espera a pessoa atualizar */
  updateReady: boolean;
}

/** No celular, instalação e atualização são do Android. */
const NATIVE: WebAppState = { install: 'installed', protected: true, updateReady: false };

export const useWebApp = (): WebAppState => NATIVE;
/** Abre o convite do navegador. `true` = a pessoa aceitou. */
export const installWebApp = (): Promise<boolean> => Promise.resolve(false);
/** Pede para o navegador não apagar os dados. */
export const protectStorage = (): Promise<boolean> => Promise.resolve(true);
/** Troca para a versão nova e recarrega. */
export const applyUpdate = (): void => {};
