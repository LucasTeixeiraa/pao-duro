import { StyleSheet } from 'react-native';
import { spacing } from '../../theme/spacing';

/** Espaçamento comum ao conteúdo das folhas de formulário. */
export const sheetStyles = StyleSheet.create({
  form: {
    gap: spacing[8],
    paddingBottom: spacing[6],
  },
  row: {
    flexDirection: 'row',
    gap: spacing[6],
  },
  flex: {
    flex: 1,
  },
});

/** Mostra o erro de uma operação em um alerta com texto para o usuário. */
export const errorMessage = (err: unknown, fallback = 'Tente novamente.'): string =>
  err instanceof Error && err.message ? err.message : fallback;
