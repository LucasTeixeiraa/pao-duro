import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { HouseholdChoice } from '../components/couple/HouseholdOptions';
import { useFinancial } from '../context/FinancialContext';
import { useDatabase } from '../db/DatabaseContext';
import { applyFirstRunSetup, FirstRunAccount, needsFirstRun } from '../db/firstRunSetup';
import { AppSettingsRepository, SETTING_KEYS } from '../db/repositories';
import { HouseholdEarner } from '../domain/household';
import { isCreditMethodName } from '../utils/billing';

/** App vazio: abre o primeiro uso guiado por cima das abas, uma vez. Montado no layout das abas. */
export function useFirstRunRedirect(): void {
  const router = useRouter();
  const { db } = useDatabase();
  const { isLoading } = useFinancial();
  const checked = useRef(false);
  useEffect(() => {
    if (!db || isLoading || checked.current) return;
    checked.current = true;
    needsFirstRun(db)
      .then((needed) => {
        if (needed) router.push('/welcome');
      })
      .catch((err) => console.warn('[Primeiro uso] falha ao verificar', err));
  }, [db, isLoading, router]);
}

/** Contas que quase todo mundo usa já vêm ligadas; as outras a pessoa liga. */
const USED_BY_DEFAULT = ['checking', 'cash'];

/** Estado do primeiro uso. Nada é gravado até o fim: voltar ou fechar não muda o app. */
export function useFirstRunForm() {
  const { db } = useDatabase();
  const { activeAccounts, paymentMethods, userProfile, updateUserProfile, setHouseholdMode, reloadAllData } =
    useFinancial();
  const [name, setName] = useState('');
  const [choice, setChoice] = useState<HouseholdChoice>('solo');
  const [earner, setEarner] = useState<HouseholdEarner>('me');
  const [accounts, setAccounts] = useState<FirstRunAccount[]>(() =>
    activeAccounts.map((a) => ({
      key: a.id,
      id: a.id,
      name: a.name,
      used: USED_BY_DEFAULT.includes(a.type),
      balanceCents: 0,
    }))
  );
  const [chosen, setChosen] = useState<Record<string, string | null>>({});
  const [saving, setSaving] = useState(false);
  const nextKey = useRef(1);

  const usedAccounts = useMemo(() => accounts.filter((a) => a.used), [accounts]);
  // Compra no crédito vai para a fatura: não tem conta
  const methods = useMemo(() => paymentMethods.filter((m) => !isCreditMethodName(m.name)), [paymentMethods]);
  /** Escolha da pessoa; senão a conta de sempre da forma, se ela ficou; senão a primeira. */
  const paymentAccounts = useMemo(() => {
    const used = new Set(usedAccounts.map((a) => a.key));
    return Object.fromEntries(
      methods.map((m) => {
        const picked = chosen[m.id];
        if (picked === null || (picked !== undefined && used.has(picked))) return [m.id, picked];
        if (m.accountId && used.has(m.accountId)) return [m.id, m.accountId];
        // Vale sem conta de vale não sai da conta corrente
        return [m.id, /vale|voucher/i.test(m.name) ? null : (usedAccounts[0]?.key ?? null)];
      })
    ) as Record<string, string | null>;
  }, [methods, chosen, usedAccounts]);

  const updateAccount = (key: string, patch: Partial<FirstRunAccount>) =>
    setAccounts((prev) => prev.map((a) => (a.key === key ? { ...a, ...patch } : a)));
  const addAccount = () =>
    setAccounts((prev) => [...prev, { key: `nova-${nextKey.current++}`, name: '', used: true, balanceCents: 0 }]);

  /** Grava tudo de uma vez. */
  const save = async () => {
    if (!db) throw new Error('O banco ainda está abrindo. Tente de novo.');
    setSaving(true);
    try {
      await applyFirstRunSetup(db, { accounts, paymentAccounts });
      if (name.trim()) await updateUserProfile({ ...userProfile, name: name.trim() });
      if (choice !== 'solo') await setHouseholdMode(choice, earner);
      await reloadAllData();
    } finally {
      setSaving(false);
    }
  };

  /** Segue com as contas e formas padrão. */
  const skip = async () => {
    if (db) await AppSettingsRepository.setBool(db, SETTING_KEYS.firstRunDone, true);
  };

  return {
    name,
    setName,
    choice,
    setChoice,
    earner,
    setEarner,
    accounts,
    usedAccounts,
    updateAccount,
    addAccount,
    methods,
    paymentAccounts,
    choosePaymentAccount: (methodId: string, key: string | null) =>
      setChosen((prev) => ({ ...prev, [methodId]: key })),
    saving,
    save,
    skip,
  };
}

export type FirstRunForm = ReturnType<typeof useFirstRunForm>;
