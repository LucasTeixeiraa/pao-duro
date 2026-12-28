import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useFinancial } from '../context/FinancialContext';
import { describeTransactionLock } from '../domain/closures';
import { HouseFunding } from '../domain/household';
import { buildEditedTransaction, EditDraft, isCreditDraft } from '../domain/transactions/editTransaction';
import { Transaction, TransactionClassification } from '../types';
import { toCents } from '../utils/currencyMath';
import { runWithPressLock } from '../utils/pressLock';

/**
 * Estado e regras da edição de um lançamento. Transferência e ajuste só mudam valor, data,
 * descrição e contas; compra no crédito vai para a fatura e não mexe em conta.
 */
export function useEditTransactionForm(transaction: Transaction, onSaved: () => void) {
  const {
    categories,
    allCategories,
    accounts,
    activeAccounts,
    creditCards,
    paymentMethods,
    updateTransaction,
    getTransactionTags,
    closures,
    isSharedAccountActive,
    isSingleIncome,
    household,
    events,
  } = useFinancial();

  // Acerto do casal trava valor, data, conta e divisão; mês fechado só avisa
  const lock = describeTransactionLock(transaction, closures);
  const isLocked = lock?.kind === 'settled';
  const isTransfer = transaction.classification === 'transferencia_interna';
  const isMovement = isTransfer || transaction.classification === 'ajuste_saldo';

  const [classification, setClassification] = useState<TransactionClassification>(transaction.classification);
  const [cents, setCents] = useState(toCents(Math.abs(transaction.amount)));
  const [title, setTitle] = useState(transaction.title);
  const [dateTime, setDateTime] = useState(transaction.date);
  const [categoryId, setCategoryId] = useState(transaction.categoryId);
  const [subcategory, setSubcategory] = useState<string | undefined>(transaction.subcategory);
  const [paymentMethodId, setPaymentMethodId] = useState<string | undefined>(transaction.paymentMethodId);
  const [accountId, setAccountId] = useState<string | undefined>(transaction.accountId);
  const [destinationId, setDestinationId] = useState<string | undefined>(transaction.destinationAccountId);
  const [cardId, setCardId] = useState<string | undefined>(
    () => transaction.creditCardId ?? creditCards.find((c) => c.isActive)?.id
  );
  const [isShared, setIsShared] = useState(Boolean(transaction.isShared));
  // Gasto da casa (uma renda só). O que já estava dividido continua no acerto, com o controle antigo.
  const isHouseItem = transaction.isShared ? Boolean(transaction.houseFunding) : isSingleIncome;
  const [houseFunding, setHouseFundingState] = useState<HouseFunding>(
    transaction.houseFunding ?? (transaction.accountId || transaction.creditCardId ? 'received' : 'house')
  );
  const canChooseFunding =
    isHouseItem && household.earner === 'partner' && (transaction.paidBy ?? 'me') === 'me';
  const paidFromHouse = isShared && canChooseFunding && houseFunding === 'house';
  const [eventId, setEventId] = useState<string | undefined>(transaction.eventId);
  const [receiptUri, setReceiptUri] = useState<string | undefined>(transaction.receiptUri);
  const [tags, setTags] = useState<string[]>(transaction.tags ?? []);
  const [saving, setSaving] = useState(false);
  // Trava síncrona: o estado `saving` sozinho deixa passar dois toques no mesmo frame
  const saveLock = useRef(false);

  useEffect(() => {
    let mounted = true;
    getTransactionTags(transaction.id)
      .then((loaded) => {
        if (mounted && loaded.length > 0) setTags(loaded);
      })
      .catch((err) => console.warn('[edição] falha ao ler as tags do lançamento:', err));
    return () => {
      mounted = false;
    };
  }, [transaction.id, getTransactionTags]);

  const typeCategories = useMemo(
    () =>
      categories
        .filter((c) => c.classification === classification)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [categories, classification]
  );
  const category =
    typeCategories.find((c) => c.id === categoryId) ??
    // Categoria inativa continua aparecendo no lançamento antigo que a usa
    allCategories.find((c) => c.id === categoryId) ??
    null;
  const paymentMethod = paymentMethods.find((p) => p.id === paymentMethodId) ?? null;
  const isIncome = classification === 'receita';
  const account = accounts.find((a) => a.id === accountId);
  const destination = accounts.find((a) => a.id === destinationId);
  const card = creditCards.find((c) => c.id === cardId);
  const draft: EditDraft = {
    title,
    cents,
    dateTime,
    classification,
    category,
    subcategory,
    paymentMethodId,
    paymentMethod,
    accountId,
    destinationId,
    card,
    hasActiveCard: creditCards.some((c) => c.isActive),
    isShared,
    houseFunding: isHouseItem ? (canChooseFunding ? houseFunding : 'house') : undefined,
    eventId,
    tags,
    receiptUri,
  };
  const isCredit = isCreditDraft(transaction, draft);

  /** Cada tipo tem as suas categorias: ao trocar, começa pela primeira do tipo novo. */
  const changeType = (type: TransactionClassification) => {
    if (type === classification) return;
    setClassification(type);
    const first = categories
      .filter((c) => c.classification === type)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0];
    setCategoryId(first?.id ?? '');
    setSubcategory(first?.subcategories[0]);
  };

  const selectPaymentMethod = (id: string) => {
    setPaymentMethodId(id);
    const method = paymentMethods.find((p) => p.id === id);
    // Saindo do crédito (ou já com conta), a conta passa a ser a da forma de pagamento.
    // Lançamento antigo sem conta continua sem conta: não mexe em saldo sem o usuário escolher.
    if (method?.accountId && (accountId || transaction.creditCardId)) setAccountId(method.accountId);
  };

  /** Conta da casa: sai do outro celular. Dinheiro recebido: sai da conta da forma de pagamento. */
  const setHouseFunding = (next: HouseFunding) => {
    setHouseFundingState(next);
    if (next === 'house') setAccountId(undefined);
    else if (!accountId) setAccountId(paymentMethod?.accountId ?? activeAccounts[0]?.id);
  };

  /** O que falta para salvar, ou null. */
  const missing = isMovement ? null : !category ? 'a categoria' : isCredit && !paidFromHouse && !card ? 'o cartão' : null;

  const save = () =>
    runWithPressLock(saveLock, async () => {
      if (cents <= 0) return;
      if (missing) {
        Alert.alert('Quase lá', `Escolha ${missing}.`);
        return;
      }
      setSaving(true);
      try {
        await updateTransaction(buildEditedTransaction(transaction, draft));
        onSaved();
      } catch (err) {
        Alert.alert('Não foi possível salvar', err instanceof Error ? err.message : 'Tente novamente.');
      } finally {
        setSaving(false);
      }
    });

  return {
    lock,
    isLocked,
    isTransfer,
    isMovement,
    isIncome,
    isCredit,
    classification,
    changeType,
    cents,
    setCents,
    title,
    setTitle,
    dateTime,
    setDateTime,
    typeCategories,
    category,
    subcategory,
    selectCategory: (id: string, sub: string | null) => {
      setCategoryId(id);
      setSubcategory(sub ?? undefined);
    },
    paymentMethod,
    selectPaymentMethod,
    account,
    setAccountId,
    destination,
    setDestinationId,
    card,
    setCardId,
    isShared,
    setIsShared,
    isHouseItem,
    houseFunding: canChooseFunding ? houseFunding : undefined,
    setHouseFunding,
    paidFromHouse,
    // Fora do pareamento a divisão não vale; um lançamento antigo já dividido ainda mostra o controle
    canSplit: !isIncome && !isMovement && (isSharedAccountActive || Boolean(transaction.isShared)),
    events,
    event: events.find((e) => e.id === eventId),
    setEventId,
    receiptUri,
    setReceiptUri,
    tags,
    toggleTag: (name: string) =>
      setTags((prev) => (prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name])),
    activeAccounts,
    activeCards: creditCards.filter((c) => c.isActive),
    paymentMethods,
    accounts,
    saving,
    canSave: cents > 0 && !saving,
    save,
  };
}

export type EditTransactionForm = ReturnType<typeof useEditTransactionForm>;
