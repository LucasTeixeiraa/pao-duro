#!/usr/bin/env node
/**
 * Gera um backup com dados inventados para testar no emulador (nunca use dados reais).
 *
 *   node scripts/gerar-dados-ficticios.mjs [AAAA-MM-DD] [saida.json]
 *
 * Padrões: data de hoje (local) e .maestro/fixtures/paoduro-ficticio.json.
 * Restaure no app em Ajustes › Arquivo local. Precisa do Node 22.18+ (type stripping).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateFictitiousBackup } from '../src/data/fictitious/generateFictitiousBackup.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const until = process.argv[2] ?? today;
const out = resolve(root, process.argv[3] ?? '.maestro/fixtures/paoduro-ficticio.json');

const base = JSON.parse(readFileSync(resolve(root, 'src/data/initialUserBackup.json'), 'utf8'));
const backup = generateFictitiousBackup(base.categories, { until });
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(backup, null, 2));
console.log(`${backup.transactions.length} lançamentos fictícios até ${until} → ${out}`);
