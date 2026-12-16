import { SavingsGoalRepository } from '../repositories/SavingsGoalRepository';
import { createBootstrappedDatabase } from './support/sqliteSimulator';

// Caixinha sem meta (alvo 0) nunca fica "concluída": senão o aporte programado some
describe('SavingsGoalRepository: conclusão só com meta', () => {
  async function setup(targetAmount: number) {
    const db = await createBootstrappedDatabase();
    const goal = await SavingsGoalRepository.insert(db, {
      name: 'Reserva',
      targetAmount,
      currentAmount: 0,
      color: '#000000',
      icon: 'cube',
      autoAmount: 150,
      autoDay: 17,
    } as never);
    return { db, goal };
  }

  it('editar caixinha sem meta não a conclui', async () => {
    const { db, goal } = await setup(0);
    await SavingsGoalRepository.update(db, { ...goal, name: 'Reserva 2' });
    expect((await SavingsGoalRepository.getById(db, goal.id))?.isCompleted).toBe(false);
  });

  it('guardar numa caixinha sem meta não a conclui', async () => {
    const { db, goal } = await setup(0);
    await SavingsGoalRepository.deposit(db, goal.id, 50);
    expect((await SavingsGoalRepository.getById(db, goal.id))?.isCompleted).toBe(false);
  });

  it('subir a meta acima do guardado reabre a caixinha', async () => {
    const { db, goal } = await setup(100);
    await SavingsGoalRepository.deposit(db, goal.id, 100);
    expect((await SavingsGoalRepository.getById(db, goal.id))?.isCompleted).toBe(true);
    const done = (await SavingsGoalRepository.getById(db, goal.id))!;
    await SavingsGoalRepository.update(db, { ...done, targetAmount: 500 });
    expect((await SavingsGoalRepository.getById(db, goal.id))?.isCompleted).toBe(false);
  });
});
