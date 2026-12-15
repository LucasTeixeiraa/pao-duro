/**
 * Gravador de Diagnóstico (PR #5B). Registra no aparelho as notificações que
 * chegaram e o que o parser fez com cada uma, para criar casos de teste de bancos
 * novos (skill `novo-parser-de-banco`). Nada sai do aparelho sem o usuário
 * compartilhar, e o texto é guardado já mascarado: dígitos, nomes de pessoas e
 * e-mails nunca são gravados.
 */
import { SHELL_TEST_PACKAGE } from './institutions';
import { parseNotification } from './parseNotification';
import { DiscardReason, Institution, NotificationIntent, ParseResult, RawNotification } from './types';

/** Quantos registros ficam guardados (os mais antigos saem primeiro). */
export const DIAGNOSTICS_MAX = 100;

export interface DiagnosticEntry {
  /** Hora em que o Android postou a notificação (ms). */
  at: number;
  packageName: string;
  /** Título e texto já mascarados. */
  title: string;
  text: string;
  /** `fila` quando virou item; senão, o motivo do descarte. */
  outcome: 'fila' | DiscardReason;
  institution?: Institution;
  intent?: NotificationIntent;
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const NAME_WORD = "[A-ZÀ-Þ][A-Za-zÀ-ÿ'’]+";
const CONNECTOR = '(?:da|de|do|das|dos|e)';
/** Nome de pessoa (ou empresa) depois de "de"/"para": é a contraparte do Pix ou TED. */
const COUNTERPART = new RegExp(`\\b(de|para)(\\s+)(${NAME_WORD}(?:\\s+(?:${CONNECTOR}\\s+)?${NAME_WORD})*)`, 'g');
const NAME_WORD_GLOBAL = new RegExp(NAME_WORD, 'g');

const hideWord = (word: string) => word[0] + '*'.repeat(word.length - 1);

/**
 * Mascara o que identifica alguém e mantém o formato que o parser lê:
 * - e-mails viram `***@***`;
 * - nomes depois de "de"/"para" ficam só com a inicial;
 * - cada dígito vira 1 (o valor continua com cara de valor; o cartão, de cartão).
 *
 * O estabelecimento (depois de "em") fica como está: é ele que a sugestão de
 * categoria usa.
 */
export function maskSensitive(text: string): string {
  return text
    .replace(EMAIL, '***@***')
    .replace(COUNTERPART, (_m, prep: string, space: string, name: string) =>
      `${prep}${space}${name.replace(NAME_WORD_GLOBAL, hideWord)}`
    )
    .replace(/\d/g, '1');
}

const isTestPackage = (packageName: string) => packageName === SHELL_TEST_PACKAGE;

function outcomeOf(result: ParseResult): Pick<DiagnosticEntry, 'outcome' | 'institution' | 'intent'> {
  if (!result.ok) return { outcome: result.reason };
  return { outcome: 'fila', institution: result.item.institution, intent: result.item.intent };
}

/** Uma entrada por notificação: resultado do parser no texto real, texto guardado mascarado. */
export function diagnose(raws: RawNotification[], testMode: boolean): DiagnosticEntry[] {
  return raws.map((raw) => ({
    at: raw.postedAt,
    packageName: raw.packageName,
    title: maskSensitive(raw.title ?? ''),
    text: maskSensitive(raw.text ?? ''),
    ...outcomeOf(parseNotification(raw, { testMode })),
  }));
}

/** Junta os registros novos ao log: mais novo primeiro, no máximo `max`. */
export function appendDiagnostics(
  log: DiagnosticEntry[],
  entries: DiagnosticEntry[],
  max = DIAGNOSTICS_MAX
): DiagnosticEntry[] {
  return [...entries].sort((a, b) => b.at - a.at).concat(log).slice(0, max);
}

const quote = (s: string) => JSON.stringify(s);

/**
 * Caso de teste do Jest para `parseNotification`, pronto para colar em
 * `src/domain/notifications/__tests__/parseNotification.test.ts`. O esperado vem
 * do parser rodando no próprio texto mascarado; se a máscara mudar o resultado,
 * o caso traz um aviso para conferir.
 */
export function toTestCase(entry: DiagnosticEntry): string {
  const testMode = isTestPackage(entry.packageName);
  const masked = parseNotification(
    { packageName: entry.packageName, title: entry.title, text: entry.text, postedAt: 0 },
    { testMode }
  );
  const label = `${entry.institution ?? entry.packageName}: ${entry.title}`.replace(/'/g, "\\'");
  const expectation = masked.ok
    ? `{ ok: true, item: { institution: '${masked.item.institution}', intent: '${masked.item.intent}', amountCents: ${masked.item.amountCents} } }`
    : `{ ok: false, reason: '${masked.reason}' }`;
  const maskedOutcome = outcomeOf(masked);
  const warning =
    maskedOutcome.outcome !== entry.outcome || maskedOutcome.intent !== entry.intent
      ? `  // Atenção: no texto real o resultado foi "${entry.intent ?? entry.outcome}"; a máscara mudou o resultado.\n`
      : '';

  return [
    `it('${label}', () => {`,
    warning + '  const r = parseNotification(',
    `    { packageName: ${quote(entry.packageName)}, title: ${quote(entry.title)}, text: ${quote(entry.text)}, postedAt: 0 },`,
    `    { testMode: ${testMode} }`,
    '  );',
    `  expect(r).toMatchObject(${expectation});`,
    '});',
  ].join('\n');
}
