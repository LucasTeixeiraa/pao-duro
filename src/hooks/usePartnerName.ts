import { useEffect, useState } from 'react';
import { getPartnerName } from '../db/coupleLink';
import { useDatabase } from '../db/DatabaseContext';

/** Nome do(a) parceiro(a) pareado(a) (ex.: "Bia"), ou "parceiro(a)" sem nome salvo. */
export function usePartnerName(): string {
  const { db } = useDatabase();
  const [name, setName] = useState('parceiro(a)');
  useEffect(() => {
    if (!db) return;
    let alive = true;
    getPartnerName(db)
      .then((value) => {
        if (alive) setName(value);
      })
      .catch((err) => console.warn('[Casal] Falha ao ler o nome do parceiro', err));
    return () => {
      alive = false;
    };
  }, [db]);
  return name;
}
