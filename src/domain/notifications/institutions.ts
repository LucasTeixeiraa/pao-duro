import { Institution } from './types';

/**
 * Pacotes Android de cada emissor/carteira. É a allowlist que o serviço nativo
 * recebe: notificação de qualquer outro app é descartada ainda no Kotlin.
 *
 * Os pacotes marcados "a confirmar" vêm de fontes públicas e ainda não foram
 * vistos num aparelho real; confirme com o Gravador de Diagnóstico (PR #5B).
 */
export const INSTITUTION_PACKAGES: Record<Institution, string[]> = {
  nubank: ['com.nu.production'],
  itau: ['com.itau', 'com.itau.iti', 'com.itaucard'], // iti e Itaú Cartões: a confirmar
  swile: ['com.swile.app', 'br.com.swile'], // a confirmar
  bb: ['br.com.bb.android'],
  caixa: ['br.com.gabba.Caixa', 'br.gov.caixa.tem'],
  btg: ['com.btg.pactual.banking', 'com.btgpactual.pangea'], // a confirmar
  samsung_wallet: ['com.samsung.android.spay'],
  google_wallet: ['com.google.android.apps.walletnfcrel'],
};

/** Carteiras (Tier 2): repetem a compra do emissor e são fundidas com ela. */
export const WALLET_INSTITUTIONS: ReadonlySet<Institution> = new Set(['samsung_wallet', 'google_wallet']);

export const INSTITUTION_LABELS: Record<Institution, string> = {
  nubank: 'Nubank',
  itau: 'Itaú',
  swile: 'Swile',
  bb: 'Banco do Brasil',
  caixa: 'Caixa',
  btg: 'BTG Pactual',
  samsung_wallet: 'Samsung Wallet',
  google_wallet: 'Google Wallet',
};

/**
 * Pacote do `adb shell cmd notification post`. Só entra na allowlist no modo de
 * teste; aí a instituição vem de um prefixo no título: "[nubank] Compra aprovada".
 */
export const SHELL_TEST_PACKAGE = 'com.android.shell';

const PACKAGE_TO_INSTITUTION = new Map<string, Institution>(
  (Object.entries(INSTITUTION_PACKAGES) as [Institution, string[]][]).flatMap(([inst, pkgs]) =>
    pkgs.map((p) => [p, inst] as [string, Institution])
  )
);

const TEST_PREFIX = /^\s*\[([a-z_]+)\]\s*/i;

export function allowedPackages(testMode: boolean): string[] {
  const all = [...PACKAGE_TO_INSTITUTION.keys()];
  return testMode ? [...all, SHELL_TEST_PACKAGE] : all;
}

/**
 * Instituição de uma notificação e o título sem o prefixo de teste.
 * Pacote fora da allowlist → null.
 */
export function resolveInstitution(
  packageName: string,
  title: string,
  testMode: boolean
): { institution: Institution; title: string } | null {
  const known = PACKAGE_TO_INSTITUTION.get(packageName);
  if (known) return { institution: known, title };
  if (!testMode || packageName !== SHELL_TEST_PACKAGE) return null;
  const match = TEST_PREFIX.exec(title);
  const inst = match?.[1].toLowerCase() as Institution | undefined;
  if (!inst || !(inst in INSTITUTION_PACKAGES)) return null;
  return { institution: inst, title: title.replace(TEST_PREFIX, '') };
}
