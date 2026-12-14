import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { AppSettingsRepository, SETTING_KEYS } from '../db/repositories';
import { toCents } from '../utils/currencyMath';

/**
 * Decide se pede o saldo inicial das contas: uma vez, depois da carga,
 * quando todas as contas (fora investimentos) estão zeradas e o pedido
 * ainda não foi atendido nem dispensado.
 */
export function useOpeningBalancePrompt() {
  const { db } = useDatabase();
  const { isLoading, activeAccounts } = useFinancial();
  const [visible, setVisible] = useState(false);
  const checkedRef = useRef(false);

  const accounts = useMemo(
    () => activeAccounts.filter((a) => a.type !== 'investment'),
    [activeAccounts]
  );
  const allZero = accounts.length > 0 && accounts.every((a) => toCents(a.balance) === 0);

  useEffect(() => {
    if (isLoading || !db || checkedRef.current) return;
    checkedRef.current = true;
    if (!allZero) return;
    void AppSettingsRepository.getBool(db, SETTING_KEYS.openingBalancePromptDone, false).then(
      (done) => {
        if (!done) setVisible(true);
      }
    );
  }, [isLoading, db, allZero]);

  const finish = useCallback(() => {
    setVisible(false);
    if (db) void AppSettingsRepository.setBool(db, SETTING_KEYS.openingBalancePromptDone, true);
  }, [db]);

  return { visible, accounts, finish };
}
