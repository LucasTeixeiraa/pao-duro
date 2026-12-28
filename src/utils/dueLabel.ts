import { colors } from '../theme/colors';

/** Prazo de uma conta em relação a hoje: usado no Início e nos widgets. */
export function dueLabel(daysUntil: number, dueDate: string): { text: string; color: string } {
  if (daysUntil < 0) return { text: `Atrasada ${-daysUntil} d`, color: colors.danger };
  if (daysUntil === 0) return { text: 'Vence hoje', color: colors.warning };
  if (daysUntil === 1) return { text: 'Vence amanhã', color: colors.warning };
  if (daysUntil <= 7) return { text: `Em ${daysUntil} dias`, color: colors.textSecondary };
  return { text: `Dia ${dueDate.slice(8)}/${dueDate.slice(5, 7)}`, color: colors.textSecondary };
}
