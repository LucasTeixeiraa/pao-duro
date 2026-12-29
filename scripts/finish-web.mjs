/**
 * Termina o build web: deixa o app instalável, com abertura sem internet e sem falar com ninguém
 * de fora. Uso: node scripts/finish-web.mjs <pasta do build>
 *
 * Fica aqui, e não em `public/index.html`, porque o servidor de desenvolvimento usa o mesmo
 * modelo e quebraria com a política de segurança e com o cache.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = process.argv[2];
if (!dist || !existsSync(join(dist, 'index.html'))) {
  console.error('Uso: node scripts/finish-web.mjs <pasta do build>, depois do expo export.');
  process.exit(1);
}
const fail = (message) => {
  console.error(`finish-web: ${message}`);
  process.exit(1);
};
const at = (file) => join(dist, file);

// ─── Página ──────────────────────────────────────────────────────────────────

/** Só o próprio site. Os estilos do react-native-web são escritos na página; o SQLite é WebAssembly. */
const CSP = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "connect-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

let html = readFileSync(at('index.html'), 'utf8');
if (html.includes('Content-Security-Policy')) fail('este build já foi terminado; gere outro.');
const base = html.match(/src="([^"]*)\/_expo\/static\/js\/web\//)?.[1];
if (base === undefined) fail('não achei os scripts do Expo no index.html.');

// A política vem antes de qualquer script ou estilo, senão não vale para eles
html = html.replace(/<meta charset="utf-8"\s*\/?>/, (charset) => `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
html = html.replace(
  '</head>',
  `<link rel="manifest" href="${base}/manifest.webmanifest" />
    <link rel="apple-touch-icon" href="${base}/icons/apple-touch-icon.png" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Pão Duro" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black" />
    <script src="${base}/boot.js"></script>
  </head>`
);
if (!html.includes('Content-Security-Policy') || !html.includes('manifest.webmanifest')) fail('o modelo do index.html mudou.');
writeFileSync(at('index.html'), html);
// O GitHub Pages mostra o 404.html para qualquer endereço que não seja um arquivo: é o próprio app
copyFileSync(at('index.html'), at('404.html'));

// ─── Service worker ──────────────────────────────────────────────────────────

const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(dist, join(entry.parentPath, entry.name)).split(sep).join('/'))
  // Só o que o app usa em execução
  .filter((file) => !['404.html', 'sw.js', 'metadata.json', '.nojekyll'].includes(file) && !file.endsWith('.map'))
  .sort();
for (const needed of [/^index\.html$/, /\.wasm$/, /\/worker-[0-9a-f]+\.js$/, /Ionicons.*\.ttf$/, /^icons\/icon-512\.png$/]) {
  if (!files.some((file) => needed.test(file))) fail(`falta no build: ${needed}`);
}
const template = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'web', 'sw.js'), 'utf8');
// Mudou o próprio service worker? Também é outra versão
const digest = createHash('sha256').update(template);
for (const file of files) digest.update(file).update(readFileSync(at(file)));
const version = digest.digest('hex').slice(0, 12);

writeFileSync(
  at('sw.js'),
  // Nomes crus: o navegador pede `[id]-….js` com os colchetes, e o cache compara o endereço exato
  template.replace("'__VERSION__'", JSON.stringify(version)).replace('__FILES__', () => JSON.stringify(files))
);
const total = files.reduce((sum, file) => sum + readFileSync(at(file)).length, 0);
console.log(`Versão web ${version}: ${files.length} arquivos sem internet, ${(total / 1e6).toFixed(1)} MB, em "${base || '/'}".`);
