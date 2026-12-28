import { useEffect, useState } from 'react';
import { useFinancial } from '../context/FinancialContext';
import { DEFAULT_PARTNER_NAME, getPartnerName } from '../db/coupleLink';
import { useDatabase } from '../db/DatabaseContext';

/** Nome da outra pessoa (ex.: "Bia"), ou "seu par" sem nome salvo. Relido depois de sincronizar. */
export function usePartnerName(): string {
  const { db } = useDatabase();
  const { transactionsVersion } = useFinancial();
  const [name, setName] = useState(DEFAULT_PARTNER_NAME);
  useEffect(() => {
    if (!db) return;
    let alive = true;
    getPartnerName(db)
      .then((value) => {
        if (alive) setName(value);
      })
      .catch((err) => console.warn('[Casal] Falha ao ler o nome da outra pessoa', err));
    return () => {
      alive = false;
    };
  }, [db, transactionsVersion]);
  return name;
}
