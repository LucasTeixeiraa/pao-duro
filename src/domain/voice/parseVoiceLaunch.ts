/**
 * Frase falada → rascunho de lançamento ("gastei 45 no mercado no débito").
 * Puro e offline: recebe o texto já reconhecido pelo aparelho e o catálogo de
 * categorias e formas de pagamento. Sem valor, devolve null. Quem salva é o usuário.
 */
export interface VoiceCatalog {
  categories: { id: string; name: string; subcategories: string[] }[];
  paymentMethods: { id: string; name: string }[];
}

export interface VoiceDraft {
  amountCents: number;
  direction: 'entrada' | 'saida';
  title: string | null;
  categoryId: string | null;
  subcategory: string | null;
  paymentMethodId: string | null;
}

const INCOMING = /\b(recebi|ganhei|entrou|caiu|recebimento)\b/;
const FILLER = new Set([
  'gastei', 'paguei', 'comprei', 'recebi', 'ganhei', 'entrou', 'caiu', 'foi', 'deu',
  'no', 'na', 'nos', 'nas', 'em', 'de', 'do', 'da', 'com', 'pelo', 'pela', 'um', 'uma',
  'reais', 'real', 'centavos', 'e', 'r', 'o', 'a',
]);

/** Minúsculas e sem acento, para comparar palavras ditas com os nomes do app. */
const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const hasWord = (text: string, phrase: string) => {
  const p = norm(phrase).trim();
  if (!p) return false;
  return new RegExp(`(^|[^a-z0-9])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(text);
};

function findAmount(text: string): { cents: number; span: string } | null {
  // "12 reais e 50 centavos"
  const rc = text.match(/(\d+)\s*reais?\s*e\s*(\d{1,2})\s*centavos?/);
  if (rc) return { cents: Number(rc[1]) * 100 + Number(rc[2]), span: rc[0] };
  // "1.200", "45,90", "45.90", "45"
  const m = text.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:[,.](\d{1,2}))?(?!\d)/);
  if (!m) return null;
  const reais = Number(m[1].replace(/\./g, ''));
  const cents = m[2] ? Number(m[2].padEnd(2, '0')) : 0;
  return { cents: reais * 100 + cents, span: m[0] };
}

function findPaymentMethod(text: string, methods: VoiceCatalog['paymentMethods']): { id: string; words: string[] } | null {
  // Nome completo primeiro ("Débito Nubank"), depois qualquer palavra dele ("débito")
  for (const m of methods) if (hasWord(text, m.name)) return { id: m.id, words: norm(m.name).split(/\s+/) };
  for (const m of methods) {
    const word = norm(m.name).split(/\s+/).find((w) => w.length >= 3 && hasWord(text, w));
    if (word) return { id: m.id, words: [word] };
  }
  return null;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function parseVoiceLaunch(spoken: string, catalog: VoiceCatalog): VoiceDraft | null {
  const text = norm(spoken).trim();
  if (!text) return null;
  const amount = findAmount(text);
  if (!amount || amount.cents <= 0) return null;

  const direction: VoiceDraft['direction'] = INCOMING.test(text) ? 'entrada' : 'saida';
  const payment = findPaymentMethod(text, catalog.paymentMethods);

  let categoryId: string | null = null;
  let subcategory: string | null = null;
  for (const c of catalog.categories) {
    const sub = c.subcategories.find((s) => hasWord(text, s));
    if (sub) {
      categoryId = c.id;
      subcategory = sub;
      break;
    }
  }
  if (!categoryId) categoryId = catalog.categories.find((c) => hasWord(text, c.name))?.id ?? null;
  const category = catalog.categories.find((c) => c.id === categoryId);

  let title: string | null = subcategory ?? category?.name ?? null;
  if (!title) {
    const skip = new Set([...FILLER, ...(payment?.words ?? [])]);
    const rest = text
      .replace(amount.span, ' ')
      .split(/[^a-z0-9]+/)
      .filter((w) => w && !skip.has(w) && !/^\d+$/.test(w));
    title = rest.length ? capitalize(restoreAccents(spoken, rest.join(' '))) : null;
  }

  return { amountCents: amount.cents, direction, title, categoryId, subcategory, paymentMethodId: payment?.id ?? null };
}

/** Devolve o trecho com a grafia original (acentos) da frase falada. */
function restoreAccents(original: string, plain: string): string {
  const words = original.split(/\s+/);
  return plain
    .split(' ')
    .map((p) => words.find((w) => norm(w).replace(/[^a-z0-9]/g, '') === p)?.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase() ?? p)
    .join(' ');
}
