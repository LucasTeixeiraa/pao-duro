import { colors } from '../theme/colors';

/** Dias civis de uma data 'AAAA-MM-DD' até outra (negativo = já passou). */
export const daysBetween = (from: string, to: string): number => {
  const utc = (date: string) => {
    const [y, m, d] = date.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
};

/** Prazo de uma conta em relação a hoje: usado no Início e nos widgets. */
export function dueLabel(daysUntil: number, dueDate: string): { text: string; color: string } {
  if (daysUntil < 0) return { text: `Atrasada ${-daysUntil} d`, color: colors.danger };
  if (daysUntil === 0) return { text: 'Vence hoje', color: colors.warning };
  if (daysUntil === 1) return { text: 'Vence amanhã', color: colors.warning };
  if (daysUntil <= 7) return { text: `Em ${daysUntil} dias`, color: colors.textSecondary };
  return { text: `Dia ${dueDate.slice(8)}/${dueDate.slice(5, 7)}`, color: colors.textSecondary };
}
