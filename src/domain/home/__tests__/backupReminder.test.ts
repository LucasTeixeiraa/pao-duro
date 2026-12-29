import { backupReminder, BackupReminderInput } from '../backupReminder';

const base: BackupReminderInput = {
  frequency: 'daily',
  today: '2026-12-29',
  since: '2026-12-28',
  hasFile: true,
  hasChanges: true,
  snoozedDay: null,
};
const days = (over: Partial<BackupReminderInput>) => backupReminder({ ...base, ...over })?.days ?? null;

describe('backupReminder', () => {
  it('diário: lembra a partir do dia seguinte, só se algo mudou', () => {
    expect(backupReminder(base)).toEqual({ days: 1, hasFile: true });
    expect(days({ since: '2026-12-29' })).toBeNull();
    expect(days({ since: '2026-11-29' })).toBe(30);
    expect(days({ hasChanges: false })).toBeNull();
  });

  it('semanal espera sete dias; desligado nunca lembra', () => {
    expect(days({ frequency: 'weekly', since: '2026-12-23' })).toBeNull();
    expect(days({ frequency: 'weekly', since: '2026-12-22' })).toBe(7);
    expect(days({ frequency: 'off', since: '2026-01-01' })).toBeNull();
  });

  it('sem lançamento nenhum não há o que guardar', () => {
    expect(days({ since: null })).toBeNull();
  });

  it('adiar vale só para o dia; um relógio que andou para trás não esconde o aviso para sempre', () => {
    expect(days({ snoozedDay: '2026-12-29' })).toBeNull();
    expect(days({ snoozedDay: '2026-12-28' })).toBe(1);
    expect(days({ snoozedDay: '2027-05-01' })).toBe(1);
    expect(days({ since: '2027-05-01' })).toBeNull();
  });

  it('conta dias do calendário, também na virada do horário de verão e do ano', () => {
    expect(days({ today: '2027-01-01', since: '2026-12-31' })).toBe(1);
  });
});
