import { Alert } from 'react-native';
import { router } from 'expo-router';
import { requestDeposit } from './depositRequestStore';
import { suggestContributionsAfterIncome } from '../domain/savings/scheduledContribution';
import { SavingsGoal, Transaction } from '../types';

/**
 * Depois de lançar o salário, pergunta se quer guardar nas caixinhas com aporte
 * programado que ainda faltam no mês. Só abre o Guardar preenchido: nada é
 * movido sem a confirmação de lá. O texto não leva valores (Modo Privacidade).
 */
export function promptContributionAfterSalary(
  income: Pick<Transaction, 'classification' | 'categoryId' | 'categoryName' | 'date'>,
  goals: SavingsGoal[],
  transactions: Transaction[]
): void {
  const suggestions = suggestContributionsAfterIncome(income as Transaction, goals, transactions);
  if (suggestions.length === 0) return;
  const [first] = suggestions;
  const open = (goalId: string) => {
    requestDeposit(goalId);
    router.navigate('/goals');
  };
  const names = suggestions.map((s) => s.goal.name).join(', ');
  Alert.alert(
    'Salário na conta 🐷',
    suggestions.length === 1
      ? `Que tal já guardar o valor do mês na caixinha ${first.goal.name}?`
      : `Ainda falta guardar este mês em: ${names}. Começar pela ${first.goal.name}?`,
    [
      { text: 'Agora não', style: 'cancel' },
      { text: 'Guardar', onPress: () => open(first.goal.id) },
    ]
  );
}
