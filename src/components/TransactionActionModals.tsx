import React from 'react';
import { TransactionActions } from '../hooks/useTransactionActions';
import { Transaction } from '../types';
import { useFinancial } from '../context/FinancialContext';
import { formatCurrency, maskValue } from '../utils/formatters';
import { EditTransactionModal } from './statement/EditTransactionModal';
import { ConfirmActionModal } from './ui';
import { TransactionLockSheet } from './statement/TransactionLock';
import { describeTransactionLock } from '../domain/closures';

interface TransactionActionModalsProps {
  actions: TransactionActions;
  /** Chamado ao fechar a edição (ex.: recarregar dados da tela) */
  onEditClosed?: () => void;
}

/** Explica, em uma frase, o que a exclusão faz com saldos e totais. */
function deleteEffect(tx: Transaction): string {
  if (tx.classification === 'pagamento_fatura') {
    return tx.accountId
      ? 'O valor volta para o saldo da conta e a fatura fica em aberto de novo.'
      : 'A fatura fica em aberto de novo. Nenhum saldo de conta muda.';
  }
  if (tx.classification === 'ajuste_saldo') {
    return 'O ajuste é desfeito: o saldo da conta volta ao valor anterior a ele.';
  }
  if (tx.classification === 'transferencia_interna') {
    return 'A transferência é desfeita: o valor volta para a origem e sai do destino.';
  }
  if (tx.creditCardId) {
    return 'A compra sai da fatura do cartão. O saldo das contas não muda.';
  }
  if (tx.accountId) {
    return tx.classification === 'receita'
      ? 'O valor é retirado do saldo da conta.'
      : 'O valor volta para o saldo da conta.';
  }
  return 'O lançamento sai dos totais do mês. Nenhum saldo de conta muda.';
}

/** Modais de edição e de confirmação de exclusão para listas de lançamentos. */
export const TransactionActionModals: React.FC<TransactionActionModalsProps> = ({
  actions,
  onEditClosed,
}) => {
  const { editing, setEditing, toDelete, setToDelete, isDeleting, confirmDelete, confirmDeleteSeries } =
    actions;
  const { isPrivacyMode, closures } = useFinancial();
  // Acerto do casal: o lançamento do acerto não abre para edição e nada travado é excluído
  const editLock = editing ? describeTransactionLock(editing, closures) : null;
  const deleteLock = toDelete ? describeTransactionLock(toDelete, closures) : null;
  const openBlocked = editLock?.kind === 'settlement_transfer' ? editLock : null;
  const deleteBlocked = deleteLock?.blocking ? deleteLock : null;
  const money = (value: number) => maskValue(formatCurrency(Math.abs(value)), isPrivacyMode);
  const isInstallment = Boolean(toDelete?.installmentGroupId);
  const isInvoicePayment = toDelete?.classification === 'pagamento_fatura';

  return (
    <>
      <EditTransactionModal
        visible={Boolean(editing) && !openBlocked}
        transaction={openBlocked ? null : editing}
        onClose={() => {
          setEditing(null);
          onEditClosed?.();
        }}
        onRequestDelete={(tx) => {
          setEditing(null);
          setToDelete(tx);
        }}
      />
      <TransactionLockSheet
        lock={openBlocked ?? deleteBlocked}
        attempt={openBlocked ? 'open' : 'delete'}
        onClose={() => {
          setEditing(null);
          setToDelete(null);
        }}
      />
      <ConfirmActionModal
        visible={Boolean(toDelete) && !deleteBlocked}
        variant="danger"
        title={
          isInvoicePayment ? 'Desfazer pagamento' : isInstallment ? 'Excluir parcela' : 'Excluir lançamento'
        }
        description={
          toDelete
            ? isInvoicePayment
              ? `Desfazer o pagamento "${toDelete.title}" de ${money(toDelete.amount)}?`
              : isInstallment
              ? `"${toDelete.title}" faz parte de uma compra em ${toDelete.totalInstallments ?? ''}x. Excluir só esta parcela ou toda a série? Não dá para desfazer.`
              : `Excluir "${toDelete.title}" de ${money(toDelete.amount)}? Não dá para desfazer.`
            : ''
        }
        secondaryLabel={isInstallment ? 'Excluir toda a série' : undefined}
        onSecondary={isInstallment ? confirmDeleteSeries : undefined}
        accountingEffect={toDelete ? deleteEffect(toDelete) : undefined}
        confirmLabel={isInvoicePayment ? 'Desfazer' : isInstallment ? 'Só esta parcela' : 'Excluir'}
        cancelLabel="Cancelar"
        isLoading={isDeleting}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
};
