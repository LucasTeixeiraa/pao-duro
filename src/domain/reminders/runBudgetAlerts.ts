/**
 * Disparo do alerta de teto: lê o que já foi avisado no mês, planeja com
 * `planBudgetAlerts`, dispara e grava só o que de fato saiu. Sem permissão,
 * `fire` devolve false e o alerta fica pendente para a próxima rodada.
 */
import { SQLiteDatabase } from 'expo-sqlite';
import { AppSettingsRepository, SETTING_KEYS } from '../../db/repositories/AppSettingsRepository';
import { Category, Transaction } from '../../types';
import {
  BudgetAlert,
  currentMonthKey,
  parseSentBudgetAlerts,
  planBudgetAlerts,
  serializeSentBudgetAlerts,
} from './budgetAlerts';

interface RunInput {
  categories: Category[];
  transactions: Transaction[];
  now: Date;
  fire: (alert: BudgetAlert) => Promise<boolean>;
}

export async function runBudgetAlerts(
  db: SQLiteDatabase,
  { categories, transactions, now, fire }: RunInput
): Promise<BudgetAlert[]> {
  const monthKey = currentMonthKey(now);
  const sent = parseSentBudgetAlerts(await AppSettingsRepository.get(db, SETTING_KEYS.budgetAlertsSent), monthKey);
  const fired: BudgetAlert[] = [];
  try {
    for (const alert of planBudgetAlerts({ categories, transactions, now, sent })) {
      if (await fire(alert)) fired.push(alert);
    }
  } finally {
    // Mesmo se um disparo falhar, os que já saíram ficam registrados (não repetem)
    if (fired.length > 0) {
      await AppSettingsRepository.set(
        db,
        SETTING_KEYS.budgetAlertsSent,
        serializeSentBudgetAlerts(monthKey, sent, fired)
      );
    }
  }
  return fired;
}
