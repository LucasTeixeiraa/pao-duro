import { SavingsGoalRepository } from '../repositories/SavingsGoalRepository';
import { createBootstrappedDatabase } from './support/sqliteSimulator';

// Caixinha que provisiona uma fixa: o vínculo vai para o banco; a parcela é
// sempre calculada na leitura e nunca gravada (senão ficaria velha no mês seguinte)
describe('SavingsGoalRepository: provisão de despesa anual', () => {
  async function setup() {
    const db = await createBootstrappedDatabase();
    db.raw.exec(`
      INSERT INTO fixed_expenses (id, title, amount, category_id, category_name, category_icon, category_color,
        recurrence, due_day, duration_mode, start_date, active, created_at)
        VALUES ('fx-ipva', 'IPVA', 1200, 'cat-a', 'Transporte', 'car', '#123456', 'anual', 10, 'indeterminada', '2026-02', 1, 1);
    `);
    const goal = await SavingsGoalRepository.insert(db, {
      name: 'IPVA',
      targetAmount: 0,
      currentAmount: 0,
      color: '#123456',
      icon: 'car',
      autoAmount: 400,
      autoDay: 5,
      provisionFixedId: 'fx-ipva',
      isCompleted: false,
    });
    return { db, goal };
  }

  it('grava o vínculo e não a parcela', async () => {
    const { db, goal } = await setup();
    const saved = await SavingsGoalRepository.getById(db, goal.id);
    expect(saved).toMatchObject({ provisionFixedId: 'fx-ipva', autoDay: 5 });
    expect(saved?.autoAmount).toBeUndefined();
  });

  it('editar a caixinha com a parcela calculada não a grava', async () => {
    const { db, goal } = await setup();
    await SavingsGoalRepository.update(db, { ...goal, name: 'IPVA do carro', autoAmount: 400 });
    const saved = await SavingsGoalRepository.getById(db, goal.id);
    expect(saved).toMatchObject({ name: 'IPVA do carro', provisionFixedId: 'fx-ipva' });
    expect(saved?.autoAmount).toBeUndefined();
  });

  it('desligar a provisão tira o vínculo e o aporte, e o guardado fica', async () => {
    const { db, goal } = await setup();
    await SavingsGoalRepository.deposit(db, goal.id, 400);
    const current = (await SavingsGoalRepository.getById(db, goal.id))!;
    await SavingsGoalRepository.update(db, { ...current, provisionFixedId: undefined, autoDay: undefined });
    const saved = await SavingsGoalRepository.getById(db, goal.id);
    expect(saved).toMatchObject({ currentAmount: 400, isCompleted: false });
    expect(saved?.provisionFixedId).toBeUndefined();
    expect(saved?.autoDay).toBeUndefined();
  });
});
