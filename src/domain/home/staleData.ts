/** Com menos dias que isso, ficar sem lançar é normal. */
export const STALE_AFTER_DAYS = 4;

const utcDay = (iso: string): number => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

/** Dias desde o último lançamento com data até hoje (parcela futura não conta); null se não há nenhum. */
export function daysWithoutLaunch(transactions: { date: string }[], today: string): number | null {
  let last = '';
  for (const tx of transactions) {
    const date = tx.date.slice(0, 10);
    if (date <= today && date > last) last = date;
  }
  return last ? utcDay(today) - utcDay(last) : null;
}
