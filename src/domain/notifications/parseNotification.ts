import { normalizeText } from '../../utils/text';
import { parseAmountToCents } from './amount';
import { classifyIntent } from './classifyIntent';
import { stableHash } from './hash';
import { resolveInstitution } from './institutions';
import { detectNoise } from './noiseFilter';
import { PARSERS } from './parsers';
import { ParseResult, RawNotification } from './types';

/**
 * Uma notificação crua vira um item da fila, ou um descarte com o motivo:
 * allowlist → ruído → valor → intenção → parser do emissor.
 */
export function parseNotification(raw: RawNotification, options: { testMode: boolean }): ParseResult {
  const resolved = resolveInstitution(raw.packageName, raw.title, options.testMode);
  if (!resolved) return { ok: false, reason: 'pacote_desconhecido' };
  const { institution, title } = resolved;
  const text = raw.text ?? '';

  if (detectNoise(title, text)) return { ok: false, reason: 'ruido' };

  const amountCents = parseAmountToCents(text) ?? parseAmountToCents(title);
  if (amountCents === null || amountCents <= 0) return { ok: false, reason: 'sem_valor' };

  const body = normalizeText(`${title} ${text}`);
  const intent = classifyIntent(institution, body);
  if (!intent) return { ok: false, reason: 'sem_intencao' };

  const fields = PARSERS[institution]({ title, text, body, intent, amountCents });
  return {
    ok: true,
    item: {
      ...fields,
      institution,
      intent,
      occurredAt: raw.postedAt,
      sourcePackage: raw.packageName,
      // Mesmo post (pacote, título, texto e hora) → mesmo hash: o INSERT OR IGNORE deduplica
      rawHash: stableHash(`${raw.packageName}|${raw.title}|${text}|${raw.postedAt}`),
      rawText: `${title} — ${text}`,
    },
  };
}
