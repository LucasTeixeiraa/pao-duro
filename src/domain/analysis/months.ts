/** Contas com meses civis "AAAA-MM", sem fuso. */

const pad = (n: number) => String(n).padStart(2, '0');

export function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const index = y * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

/** `count` meses terminando em `end`, do mais antigo ao mais novo. */
export const monthsEndingAt = (end: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => shiftMonth(end, i - count + 1));

export function daysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}
