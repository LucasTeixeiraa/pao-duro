import { Alert } from 'react-native';
import { router } from 'expo-router';
import { requestWithdraw } from './depositRequestStore';
import { pickProvisionWithdrawal } from '../domain/savings/annualProvision';
import { SavingsGoal } from '../types';

/**
 * Depois de lançar uma fixa provisionada, oferece resgatar o que a caixinha
 * juntou. Só abre o Resgatar preenchido: nada sai da caixinha sem confirmar.
 * O texto não leva valores (Modo Privacidade).
 */
export function promptWithdrawAfterFixedLaunch(fixedId: string, amountCents: number, goals: SavingsGoal[]): void {
  const pick = pickProvisionWithdrawal(fixedId, amountCents, goals);
  if (!pick) return;
  const goal = goals.find((g) => g.id === pick.goalId);
  if (!goal) return;
  Alert.alert(
    'Pagar com a caixinha?',
    `Você juntou dinheiro na caixinha ${goal.name} para esta conta. Quer resgatar agora?`,
    [
      { text: 'Agora não', style: 'cancel' },
      {
        text: 'Resgatar',
        onPress: () => {
          requestWithdraw(pick.goalId, pick.cents);
          router.navigate('/goals');
        },
      },
    ]
  );
}
