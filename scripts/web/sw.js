/**
 * Abre o Pão Duro sem internet. O `finish-web.mjs` troca as duas constantes abaixo a cada build.
 *
 * Todos os arquivos do app entram no cache ao instalar, e a versão nova só assume quando a pessoa
 * toca em "Atualizar": trocar no meio do uso misturaria partes de duas versões.
 */
const VERSION = '__VERSION__';
const FILES = __FILES__;

// O endereço github.io é dividido com outros sites: só mexe nos caches com este prefixo
const PREFIX = 'pao-duro-';
const CACHE = PREFIX + VERSION;
const SCOPE = self.registration.scope;
const urlOf = (file) => new URL(file, SCOPE).href;
/** Arquivos com a impressão digital do conteúdo no nome nunca mudam */
const isImmutable = (file) => /[.-][0-9a-f]{32}\./.test(file);

async function install() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    FILES.map(async (file) => {
      const url = urlOf(file);
      // O que não mudou vem da versão anterior, sem baixar de novo
      const known = isImmutable(file) ? await caches.match(url) : undefined;
      if (known) return cache.put(url, known);
      return cache.add(new Request(url, { cache: isImmutable(file) ? 'default' : 'no-cache' }));
    })
  );
}

async function activate() {
  const names = await caches.keys();
  await Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n)));
  await self.clients.claim();
}

async function respond(request) {
  const cache = await caches.open(CACHE);
  // Toda tela é a mesma página: quem escolhe a tela é o app, pelo endereço
  const page = request.mode === 'navigate';
  const cached = await cache.match(page ? urlOf('index.html') : request);
  return cached ?? fetch(request);
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(activate()));
self.addEventListener('message', (event) => {
  if (event.data === 'atualizar') self.skipWaiting();
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method === 'GET' && request.url.startsWith(SCOPE)) event.respondWith(respond(request));
});
