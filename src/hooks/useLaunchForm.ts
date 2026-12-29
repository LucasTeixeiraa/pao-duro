import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFinancial } from '../context/FinancialContext';
import {
  Account,
  Category,
  CategoryRule,
  CreditCard,
  DurationMode,
  PaymentMethod,
  RecurrenceType,
  SavingsGoal,
  TransactionClassification,
} from '../types';
import { AccountSource, resolveAccount } from '../domain/funding/resolveAccount';
import { eventForDate } from '../domain/events/events';
import { HouseFunding } from '../domain/household';
import { deriveSplitState, resolveSplitRule, SplitSource } from '../domain/splitRules';
import { promptContributionAfterSalary } from './contributionPrompt';
import { isCreditMethodName as isCreditName } from '../utils/billing';
import { fromCents, roundTo2Decimals, toCents } from '../utils/currencyMath';
import { formatCentsToBRL, getTodayDateString, getTodayDateTimeString, maskValue, monthKeyOfDate } from '../utils/formatters';
import { getNextPendingDueDate } from '../utils/recurrence';
import { FixedLaunchRequest } from './fixedLaunchStore';

export type TransferKind = 'bank_to_bank' | 'bank_to_vault' | 'vault_to_bank';

const MAX_CENTS = 99999999999;

const clampPct = (value: number): number => Math.max(0, Math.min(100, roundTo2Decimals(value)));

const sortedByOrder = (list: Category[], classification: TransactionClassification): Category[] =>
  list
    .filter((c) => c.classification === classification)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

/**
 * Estado e regras do formulário de Lançar.
 * Fluxo: valor → categoria/subcategoria → conta já preenchida → salvar.
 */
export function useLaunchForm() {
  const {
    categories,
    paymentMethods,
    accounts,
    activeAccounts,
    savingsGoals,
    transactions,
    creditCards,
    transferBetweenAccounts,
    addTransaction,
    addInstallmentTransactions,
    addFixedExpense,
    deleteFixedExpense,
    updatePaymentMethod,
    suggestCategoryForTitle,
    isSharedAccountActive,
    isSingleIncome,
    household,
    getSplitDefaults,
    sharedSummary,
    splitRules,
    events,
    isPrivacyMode,
  } = useFinancial();

  // ─── Básico ─────────────────────────────────────────────────────────────────
  const [classification, setClassification] =
    useState<TransactionClassification>('despesa_variavel');
  const [cents, setCentsState] = useState(0);
  const [title, setTitle] = useState('');
  // Data escolhida à mão (`edited`) vale para os próximos lançamentos; senão acompanha o relógio
  const [date, setDate] = useState(() => ({ value: getTodayDateTimeString(), edited: false }));
  const dateTime = date.value;
  const dateEdited = date.edited;
  const setDateTime = useCallback((value: string) => setDate({ value, edited: true }), []);
  /** Chamar ao abrir a tela: atualiza para "agora" se a data não foi escolhida à mão. */
  const refreshDateToNow = useCallback(
    () => setDate((prev) => (prev.edited ? prev : { value: getTodayDateTimeString(), edited: false })),
    []
  );
  /** Data gravada: a escolhida à mão ou o "agora" do momento de salvar. */
  const saveDateTime = useCallback(
    () => (date.edited ? date.value : getTodayDateTimeString()),
    [date]
  );
  const resetDateToNow = useCallback(
    () => setDate({ value: getTodayDateTimeString(), edited: false }),
    []
  );
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [receiptUri, setReceiptUri] = useState<string | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);

  const setCents = useCallback((value: number) => {
    if (value >= 0 && value <= MAX_CENTS) setCentsState(value);
  }, []);

  const isTransfer = classification === 'transferencia_interna';
  const isIncome = classification === 'receita';
  const isFixed = classification === 'despesa_fixa';

  // ─── Categoria e subcategoria ───────────────────────────────────────────────
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | undefined>(undefined);

  const filteredCategories = useMemo(
    () => sortedByOrder(categories, classification),
    [categories, classification]
  );
  const activeCategory: Category | null = useMemo(
    () =>
      filteredCategories.find((c) => c.id === selectedCategoryId) ?? filteredCategories[0] ?? null,
    [filteredCategories, selectedCategoryId]
  );
  // A primeira subcategoria vem sempre pré-selecionada
  const activeSubcategory: string | undefined = useMemo(() => {
    if (!activeCategory) return undefined;
    if (selectedSubcategory && activeCategory.subcategories.includes(selectedSubcategory)) {
      return selectedSubcategory;
    }
    return activeCategory.subcategories[0];
  }, [activeCategory, selectedSubcategory]);

  // ─── Rateio (só existe com conta compartilhada ativa) ───────────────────────
  const canSplit = isSharedAccountActive && !isIncome && !isTransfer;
  // Quem mexeu no switch neste lançamento; enquanto ninguém mexeu, vale a regra da categoria
  const [splitSource, setSplitSource] = useState<SplitSource>(null);
  const [isShared, setIsShared] = useState(false);
  const [defaultMyPct, setDefaultMyPct] = useState(
    () => sharedSummary?.settlement.myWeightPct ?? 50
  );
  const [mySplitPct, setMySplitPctState] = useState(defaultMyPct);
  const [splitEdited, setSplitEdited] = useState(false);

  // Percentual sugerido: proporção das rendas no mês do lançamento
  const launchMonthKey = dateTime.slice(0, 7);
  useEffect(() => {
    if (!isSharedAccountActive) return;
    let alive = true;
    getSplitDefaults(launchMonthKey)
      .then((d) => {
        if (alive) setDefaultMyPct(clampPct(d.myWeightPct));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isSharedAccountActive, getSplitDefaults, launchMonthKey]);

  // Regra de divisão (A Dois › Regras de divisão) da categoria/subcategoria escolhida
  const activeSplitRule = useMemo(
    () =>
      activeCategory
        ? resolveSplitRule(
            splitRules,
            {
              categoryId: activeCategory.id,
              subcategory: activeSubcategory,
              categoryActive: activeCategory.isActive !== false,
            },
            defaultMyPct
          )
        : null,
    [splitRules, activeCategory, activeSubcategory, defaultMyPct]
  );
  const split = useMemo(
    () =>
      deriveSplitState({
        source: splitSource,
        canSplit,
        rule: activeSplitRule,
        manual: { isShared, edited: splitEdited, myPct: mySplitPct },
        defaultMyPct,
        singleIncome: isSingleIncome,
      }),
    [splitSource, canSplit, activeSplitRule, isShared, splitEdited, mySplitPct, defaultMyPct, isSingleIncome]
  );
  // Uma renda só: quem não tem renda diz de onde saiu o dinheiro (fica para os próximos)
  const [fundingChoice, setHouseFunding] = useState<HouseFunding>('house');
  const canChooseFunding = isSingleIncome && household.earner === 'partner' && split.isShared;
  const houseFunding: HouseFunding | undefined =
    isSingleIncome && split.isShared ? (canChooseFunding ? fundingChoice : 'house') : undefined;
  /** O dinheiro sai da conta da casa, no outro aparelho: aqui não mexe em conta nem cartão */
  const paidFromHouse = canChooseFunding && houseFunding === 'house';
  const effectiveMyPct = split.myPct;
  const effectivePartnerPct = roundTo2Decimals(100 - effectiveMyPct);

  // Os chips de percentual só aparecem com o switch ligado: mexer neles fixa a escolha manual
  const setMySplitPct = useCallback((value: number) => {
    setSplitSource('manual');
    setIsShared(true);
    setMySplitPctState(clampPct(value));
    setSplitEdited(true);
  }, []);
  const resetSplitToDefault = useCallback(() => {
    setSplitSource('manual');
    setIsShared(true);
    setSplitEdited(false);
  }, []);
  /** Desligar a regra vale só para este lançamento. */
  const toggleShared = useCallback(() => {
    setSplitSource('manual');
    setIsShared(!split.isShared);
    setSplitEdited(false);
  }, [split.isShared]);
  /** Atalhos (Repetir último/favoritos): copia o rateio do lançamento original; a regra não sobrescreve. */
  const applySharedTemplate = useCallback((shared: boolean, myPct?: number, funding?: HouseFunding) => {
    setSplitSource('template');
    setIsShared(shared);
    if (funding) setHouseFunding(funding);
    if (shared && myPct !== undefined && myPct !== null) {
      setMySplitPctState(clampPct(myPct));
      setSplitEdited(true);
    } else {
      setSplitEdited(false);
    }
  }, []);

  // ─── Viagem ou evento ───────────────────────────────────────────────────────
  // O gasto das datas dele já entra; desligar vale só para este lançamento
  const [eventOff, setEventOff] = useState(false);
  const activeEvent = useMemo(
    () => (classification === 'despesa_variavel' ? eventForDate(events, dateTime.slice(0, 10)) : null),
    [classification, events, dateTime]
  );

  // ─── Forma de pagamento, conta e cartão ─────────────────────────────────────
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [installmentsCount, setInstallmentsCount] = useState(1);

  const activePaymentMethod: PaymentMethod | null = useMemo(
    () =>
      paymentMethods.find((p) => p.id === selectedPaymentMethodId) ??
      paymentMethods.find((p) => p.isFavorite) ??
      paymentMethods[0] ??
      null,
    [paymentMethods, selectedPaymentMethodId]
  );

  const activeCards = useMemo(() => creditCards.filter((c) => c.isActive), [creditCards]);
  const activeCard: CreditCard | null = useMemo(() => {
    const chosen = activeCards.find((c) => c.id === selectedCardId);
    if (chosen) return chosen;
    const method = activePaymentMethod?.name.toLowerCase() ?? '';
    const byName = activeCards.find((c) => {
      const card = c.name.toLowerCase();
      return method.includes(card) || card.includes(method);
    });
    return byName ?? activeCards[0] ?? null;
  }, [activeCards, selectedCardId, activePaymentMethod]);

  // Compra no crédito vai para a fatura do cartão e não mexe no saldo de nenhuma conta
  const isCreditPurchase =
    !isIncome && !isTransfer && !paidFromHouse && isCreditName(activePaymentMethod?.name) && activeCard !== null;
  const canInstallment = classification === 'despesa_variavel' && isCreditPurchase;

  // Conta: trocada à mão → forma escolhida → categoria → forma pré-selecionada → primeira ativa
  const [paymentChosen, setPaymentChosen] = useState(false);
  const { activeAccount, accountSource } = useMemo((): {
    activeAccount: Account | null;
    accountSource: AccountSource;
  } => {
    const { accountId, source } = resolveAccount({
      accounts,
      manualId: selectedAccountId,
      paymentAccountId: activePaymentMethod?.accountId,
      paymentChosen,
      categoryAccountId: activeCategory?.accountId,
    });
    return { activeAccount: accounts.find((a) => a.id === accountId) ?? null, accountSource: source };
  }, [accounts, selectedAccountId, activeCategory, activePaymentMethod, paymentChosen]);

  // Conta trocada à mão: oferece gravar como padrão da forma de pagamento
  const canLinkAccount =
    accountSource === 'manual' &&
    !isTransfer &&
    !paidFromHouse &&
    !isCreditName(activePaymentMethod?.name) &&
    activePaymentMethod !== null &&
    activePaymentMethod.accountId !== activeAccount?.id;
  const linkAccountToPayment = useCallback(async () => {
    if (!activePaymentMethod || !activeAccount) return;
    await updatePaymentMethod({ ...activePaymentMethod, accountId: activeAccount.id });
    setPaymentChosen(true);
    setSelectedAccountId(null);
  }, [activePaymentMethod, activeAccount, updatePaymentMethod]);

  const selectCategory = useCallback((cat: Category) => {
    setSelectedCategoryId(cat.id);
    // Trocar de categoria não desfaz a conta nem a forma de pagamento escolhidas à mão
    setSelectedSubcategory(cat.subcategories[0]);
  }, []);

  const selectClassification = useCallback(
    (type: TransactionClassification) => {
      setClassification(type);
      if (type !== 'despesa_variavel') setInstallmentsCount(1);
      if (type === 'transferencia_interna') return;
      const first = sortedByOrder(categories, type)[0];
      setSelectedCategoryId(first?.id ?? null);
      setSelectedSubcategory(first?.subcategories[0]);
      setSelectedAccountId(null);
    },
    [categories]
  );

  const selectPaymentMethod = useCallback(
    (id: string) => {
      setSelectedPaymentMethodId(id);
      setPaymentChosen(true);
      setSelectedAccountId(null);
      const method = paymentMethods.find((p) => p.id === id);
      if (!isCreditName(method?.name)) setInstallmentsCount(1);
    },
    [paymentMethods]
  );

  // ─── Sugestão de categoria pelo histórico ───────────────────────────────────
  const [suggestedRule, setSuggestedRule] = useState<CategoryRule | null>(null);
  useEffect(() => {
    let alive = true;
    const text = title.trim();
    const lookup = text.length >= 2 ? suggestCategoryForTitle(text) : Promise.resolve(null);
    lookup
      .then((rule) => {
        if (alive) setSuggestedRule(rule);
      })
      .catch(() => {
        if (alive) setSuggestedRule(null);
      });
    return () => {
      alive = false;
    };
  }, [title, suggestCategoryForTitle]);

  const applySuggestion = useCallback(() => {
    if (!suggestedRule) return;
    const cat = categories.find((c) => c.id === suggestedRule.categoryId);
    if (cat) {
      setClassification(cat.classification);
      if (cat.classification !== 'despesa_variavel') setInstallmentsCount(1);
      setSelectedCategoryId(cat.id);
      setSelectedSubcategory(suggestedRule.subcategory ?? cat.subcategories[0]);
    }
    if (suggestedRule.paymentMethodId) {
      setSelectedPaymentMethodId(suggestedRule.paymentMethodId);
      setPaymentChosen(true);
    }
    setSuggestedRule(null);
  }, [suggestedRule, categories]);

  // ─── Transferência ──────────────────────────────────────────────────────────
  const [transferKind, setTransferKind] = useState<TransferKind>('bank_to_bank');
  const [transferOriginId, setTransferOriginId] = useState<string | null>(null);
  const [transferDestAccountId, setTransferDestAccountId] = useState<string | null>(null);
  const [transferVaultId, setTransferVaultId] = useState<string | null>(null);

  const transferVault: SavingsGoal | null = useMemo(
    () => savingsGoals.find((g) => g.id === transferVaultId) ?? savingsGoals[0] ?? null,
    [savingsGoals, transferVaultId]
  );

  // "Conta" da transferência: origem ao enviar/guardar; destino ao resgatar da caixinha.
  // Sem escolha manual, Guardar/Resgatar sugerem a conta vinculada à caixinha.
  const transferAccount: Account | null = useMemo(() => {
    const chosen = accounts.find((a) => a.id === transferOriginId);
    if (chosen) return chosen;
    if (transferKind !== 'bank_to_bank' && transferVault?.accountId) {
      const linked = activeAccounts.find((a) => a.id === transferVault.accountId);
      if (linked) return linked;
    }
    return activeAccounts[0] ?? accounts[0] ?? null;
  }, [accounts, activeAccounts, transferOriginId, transferKind, transferVault]);
  const transferDestAccount: Account | null = useMemo(() => {
    const chosen = accounts.find((a) => a.id === transferDestAccountId);
    if (chosen && chosen.id !== transferAccount?.id) return chosen;
    return activeAccounts.find((a) => a.id !== transferAccount?.id) ?? null;
  }, [accounts, activeAccounts, transferDestAccountId, transferAccount]);

  // ─── Despesa fixa ───────────────────────────────────────────────────────────
  const [dueDayInput, setDueDayInput] = useState(() => {
    const today = new Date().getDate();
    return String(today <= 28 ? today : 10);
  });
  const dueDay = Math.max(1, Math.min(31, parseInt(dueDayInput || '1', 10) || 1));
  const [recurrence, setRecurrence] = useState<RecurrenceType>('mensal');
  const [customIntervalMonths, setCustomIntervalMonths] = useState<number | undefined>(undefined);
  const [durationMode, setDurationMode] = useState<DurationMode>('indeterminada');
  const [durationMonths, setDurationMonths] = useState(6);
  // Fixa nova: lançar já a cobrança da data escolhida ou só cadastrar (IPVA que vence em fevereiro)
  const [fixedLaunchNow, setFixedLaunchNow] = useState(true);
  /** Fixa que acabou de ser só cadastrada: o aviso de sucesso oferece lançar */
  const [createdFixed, setCreatedFixed] = useState<FixedLaunchRequest | null>(null);

  // ─── Salvar ─────────────────────────────────────────────────────────────────
  const resetAfterSave = useCallback(() => {
    setCentsState(0);
    setTitle('');
    setSelectedTags([]);
    setReceiptUri(undefined);
    setInstallmentsCount(1);
    setSplitSource(null);
    setIsShared(false);
    setSplitEdited(false);
    setEventOff(false);
    // Categoria, conta, forma de pagamento e data ficam para lançamentos em sequência
  }, []);

  /** Salva o lançamento. Devolve a mensagem de sucesso ou lança um Error com texto para o usuário. */
  const save = useCallback(async (): Promise<string> => {
    const amount = fromCents(cents);
    // Toast de sucesso respeita o modo privacidade
    const amountLabel = maskValue(formatCentsToBRL(cents), isPrivacyMode);
    if (amount <= 0) throw new Error('Informe um valor maior que zero.');

    setIsSaving(true);
    try {
      if (isTransfer) {
        if (!transferAccount) throw new Error('Cadastre uma conta em Carteira para transferir.');
        if (transferKind === 'bank_to_bank') {
          if (!transferDestAccount) throw new Error('Selecione a conta de destino.');
        } else if (!transferVault) {
          throw new Error('Crie uma caixinha em Carteira para guardar ou resgatar.');
        }
        await transferBetweenAccounts({
          fromAccountId: transferAccount.id,
          toAccountId: transferKind === 'bank_to_bank' ? transferDestAccount?.id : undefined,
          toSavingsGoalId: transferKind === 'bank_to_bank' ? undefined : transferVault?.id,
          amount,
          transferType: transferKind,
          date: saveDateTime(),
          note: title.trim() || undefined,
        });
        resetAfterSave();
        return transferKind === 'bank_to_vault'
          ? `${amountLabel} guardados em ${transferVault?.name}`
          : transferKind === 'vault_to_bank'
          ? `${amountLabel} resgatados para ${transferAccount.name}`
          : `${amountLabel} transferidos para ${transferDestAccount?.name}`;
      }

      if (!activeCategory) throw new Error('Selecione uma categoria.');
      const txTitle = title.trim() || activeSubcategory || activeCategory.name;
      const txDate = saveDateTime();

      // Despesa fixa: cadastra a recorrência e já lança a deste mês
      let fixedExpenseId: string | undefined;
      if (isFixed) {
        const created = await addFixedExpense({
          title: txTitle,
          amount,
          categoryId: activeCategory.id,
          categoryName: activeCategory.name,
          categoryIcon: activeCategory.icon,
          categoryColor: activeCategory.color,
          subcategory: activeSubcategory,
          paymentMethodId: activePaymentMethod?.id,
          paymentMethodName: activePaymentMethod?.name,
          recurrence,
          customIntervalMonths: recurrence === 'personalizada' ? customIntervalMonths : undefined,
          dueDay,
          durationMode,
          durationMonths: durationMode === 'meses' ? durationMonths : undefined,
          // A recorrência começa no mês da data escolhida, não no mês atual
          startDate: monthKeyOfDate(txDate),
          active: true,
        });
        fixedExpenseId = created.id;
        if (!fixedLaunchNow) {
          resetAfterSave();
          const dueDate = getNextPendingDueDate(created, getTodayDateString(), new Map());
          setCreatedFixed(dueDate ? { fixedExpenseId: created.id, dueDate } : null);
          return `Despesa fixa de ${amountLabel} cadastrada`;
        }
      }

      const shared = canSplit && split.isShared;
      const base = {
        title: txTitle,
        amount,
        date: txDate,
        classification,
        categoryId: activeCategory.id,
        categoryName: activeCategory.name,
        categoryIcon: activeCategory.icon,
        categoryColor: activeCategory.color,
        subcategory: activeSubcategory,
        paymentMethodId: activePaymentMethod?.id,
        paymentMethodName: activePaymentMethod?.name,
        creditCardId: isCreditPurchase ? activeCard?.id : undefined,
        accountId: isCreditPurchase || paidFromHouse ? undefined : activeAccount?.id,
        isShared: shared,
        paidBy: shared ? ('me' as const) : undefined,
        houseFunding: shared ? houseFunding : undefined,
        eventId: eventOff ? undefined : activeEvent?.id,
        // Sem edição manual, o lançamento acompanha o rateio do mês (proporção das rendas)
        customMyWeightPct: shared && split.edited ? effectiveMyPct : undefined,
        customPartnerWeightPct: shared && split.edited ? effectivePartnerPct : undefined,
        isFixed,
        fixedExpenseId,
        tags: selectedTags.length > 0 ? selectedTags : undefined,
        receiptUri,
      };

      const installments = canInstallment ? installmentsCount : 1;
      try {
        if (installments > 1) {
          await addInstallmentTransactions(base, installments);
        } else {
          await addTransaction(base);
        }
      } catch (err) {
        // A recorrência recém-criada não pode ficar solta sem o lançamento do mês
        if (fixedExpenseId) await deleteFixedExpense(fixedExpenseId).catch(() => undefined);
        throw err;
      }
      resetAfterSave();
      if (isIncome) promptContributionAfterSalary(base, savingsGoals, transactions);

      // Durante a viagem ou o evento, o aviso mostra que o gasto entrou nele
      const inEventLabel = base.eventId ? ` em ${activeEvent?.name}` : '';
      if (installments > 1) return `Compra de ${amountLabel} em ${installments}x registrada${inEventLabel}`;
      if (isIncome) return `Receita de ${amountLabel} registrada`;
      return isFixed
        ? `Despesa fixa de ${amountLabel} registrada`
        : `Despesa de ${amountLabel} registrada${inEventLabel}`;
    } finally {
      setIsSaving(false);
    }
  }, [
    cents, isPrivacyMode, isTransfer, isFixed, isIncome, transferAccount, transferKind, transferDestAccount,
    transferVault, transferBetweenAccounts, saveDateTime, title, activeCategory, activeSubcategory,
    addFixedExpense, deleteFixedExpense, activePaymentMethod, recurrence, customIntervalMonths, dueDay, durationMode, durationMonths, fixedLaunchNow,
    canSplit, split, houseFunding, paidFromHouse, eventOff, activeEvent, classification, isCreditPurchase, activeCard, activeAccount,
    effectiveMyPct, effectivePartnerPct, selectedTags, receiptUri, canInstallment,
    installmentsCount, addInstallmentTransactions, addTransaction, resetAfterSave, savingsGoals, transactions,
  ]);

  // Saldo da conta de origem depois deste lançamento, quando ele fica negativo (aviso no Lançar).
  // Receita, compra no crédito e resgate de caixinha não tiram dinheiro de conta.
  const overdraft = useMemo((): { accountName: string; balanceAfterCents: number } | null => {
    // Fixa só cadastrada: nada sai da conta agora
    if (cents <= 0 || (isFixed && !fixedLaunchNow)) return null;
    const source = isTransfer
      ? transferKind === 'vault_to_bank'
        ? null
        : transferAccount
      : isIncome || isCreditPurchase || paidFromHouse
        ? null
        : activeAccount;
    if (!source) return null;
    const balanceAfterCents = toCents(source.balance) - cents;
    return balanceAfterCents < 0 ? { accountName: source.name, balanceAfterCents } : null;
  }, [cents, isFixed, fixedLaunchNow, isTransfer, transferKind, transferAccount, isIncome, isCreditPurchase, paidFromHouse, activeAccount]);

  return {
    // básico
    classification, selectClassification, isTransfer, isIncome, isFixed,
    cents, setCents, title, setTitle,
    dateTime, setDateTime, dateEdited, refreshDateToNow, resetDateToNow,
    selectedTags, setSelectedTags, receiptUri, setReceiptUri,
    // categoria
    filteredCategories, activeCategory, activeSubcategory, selectCategory, setSelectedSubcategory,
    suggestedRule, applySuggestion,
    // pagamento
    activePaymentMethod, selectPaymentMethod,
    activeAccount, accountSource, setSelectedAccountId, canLinkAccount, linkAccountToPayment, overdraft,
    activeCards, activeCard, setSelectedCardId, isCreditPurchase,
    canInstallment, installmentsCount, setInstallmentsCount,
    // rateio
    canSplit, isShared: split.isShared, toggleShared, applySharedTemplate, splitEdited: split.edited,
    splitByRule: split.byRule,
    defaultMyPct, mySplitPct: effectiveMyPct, partnerSplitPct: effectivePartnerPct,
    setMySplitPct, resetSplitToDefault,
    // casa com uma renda só
    isSingleIncome, canChooseFunding, houseFunding, setHouseFunding, paidFromHouse,
    // viagem ou evento
    activeEvent, inEvent: !eventOff, setInEvent: (value: boolean) => setEventOff(!value),
    // transferência
    transferKind, setTransferKind, transferAccount, setTransferOriginId,
    transferDestAccount, setTransferDestAccountId, transferVault, setTransferVaultId,
    // despesa fixa
    dueDayInput, setDueDayInput, recurrence, setRecurrence, customIntervalMonths, setCustomIntervalMonths,
    durationMode, setDurationMode, durationMonths, setDurationMonths,
    fixedLaunchNow, setFixedLaunchNow, createdFixed, clearCreatedFixed: () => setCreatedFixed(null),
    // salvar
    isSaving, save,
  };
}

export type LaunchForm = ReturnType<typeof useLaunchForm>;
