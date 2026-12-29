import { useSyncExternalStore } from 'react';
import { isAppleTouch } from '../utils/appleTouch';
import type * as Native from './webApp';

export type { InstallWay, WebAppState } from './webApp';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
declare global {
  interface Window {
    /** Guardado pelo `public/boot.js`, porque chega antes do app */
    paoDuroInstallPrompt?: InstallPromptEvent;
  }
}

const UPDATE_CHECK_MS = 60 * 60 * 1000;

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

function installWay(): Native.InstallWay {
  if (isStandalone()) return 'installed';
  if (isAppleTouch()) return /Safari\//.test(navigator.userAgent) ? 'apple' : 'inside-app';
  return window.paoDuroInstallPrompt ? 'prompt' : 'menu';
}

let state: Native.WebAppState = { install: installWay(), protected: null, updateReady: false };
const listeners = new Set<() => void>();
const update = (patch: Partial<Native.WebAppState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

// ─── Instalar ────────────────────────────────────────────────────────────────

window.addEventListener('paoduro:install', () => update({ install: installWay() }));
window.addEventListener('appinstalled', () => {
  window.paoDuroInstallPrompt = undefined;
  update({ install: 'installed' });
});

export const installWebApp: typeof Native.installWebApp = async () => {
  const invite = window.paoDuroInstallPrompt;
  if (!invite) return false;
  // O navegador só deixa usar cada convite uma vez; se a pessoa recusar, ele manda outro
  window.paoDuroInstallPrompt = undefined;
  await invite.prompt();
  const accepted = (await invite.userChoice).outcome === 'accepted';
  update({ install: accepted ? 'installed' : installWay() });
  return accepted;
};

// ─── Proteger os dados ───────────────────────────────────────────────────────

export const protectStorage: typeof Native.protectStorage = async () => {
  const granted = (await navigator.storage?.persist?.().catch(() => false)) ?? false;
  update({ protected: granted });
  return granted;
};

async function checkStorage(): Promise<void> {
  if (await navigator.storage?.persisted?.().catch(() => false)) update({ protected: true });
  // O Firefox abre uma pergunta: lá, só quando a pessoa tocar em Ajustes
  else if (/Firefox\//.test(navigator.userAgent)) update({ protected: false });
  else await protectStorage();
}

// ─── Atualizar ───────────────────────────────────────────────────────────────

let registration: ServiceWorkerRegistration | undefined;

export const applyUpdate: typeof Native.applyUpdate = () => {
  if (registration?.waiting) registration.waiting.postMessage('atualizar');
  else window.location.reload();
};

async function watchUpdates(): Promise<void> {
  // O manifesto só existe no build publicado: no servidor de desenvolvimento nada é guardado
  const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined;
  if (!manifest || !workers) return;

  let controlled = Boolean(workers.controller);
  workers.addEventListener('controllerchange', () => {
    // Na primeira visita ele só passa a cuidar da página; depois, é a versão nova que assumiu
    if (controlled) window.location.reload();
    controlled = true;
  });

  const reg = await workers.register(new URL('sw.js', manifest.href).href);
  registration = reg;
  const notice = () => {
    if (reg.waiting && workers.controller) update({ updateReady: true });
  };
  notice();
  reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', notice));

  // O app instalado fica dias aberto: procura versão nova ao voltar para ele
  let checkedAt = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - checkedAt < UPDATE_CHECK_MS) return;
    checkedAt = Date.now();
    // Sem internet não há o que procurar
    reg.update().catch(() => {});
  });
}

const start = () => {
  void checkStorage();
  watchUpdates().catch((error) => console.warn('[web] falha ao preparar o uso sem internet:', error));
};
// Depois de a página carregar: guardar os arquivos não pode atrasar a primeira abertura
if (document.readyState === 'complete') start();
else window.addEventListener('load', start, { once: true });

// ─── React ───────────────────────────────────────────────────────────────────

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const read = () => state;

export const useWebApp: typeof Native.useWebApp = () => useSyncExternalStore(subscribe, read, read);
