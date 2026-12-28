import React from 'react';
import { InfoHelpButton } from '../ui';

/** "?" do resumo da Carteira: como saldo, caixinhas e faturas se relacionam. */
export const WalletHelpButton: React.FC = () => (
  <InfoHelpButton
    title="Como a Carteira funciona"
    subtitle="Saldos, caixinhas e faturas"
    steps={[
      {
        title: 'Saldo das contas',
        description:
          'Muda sozinho a cada lançamento com conta. Se não bater com o banco, toque na conta e em "Ajustar saldo".',
      },
      {
        title: 'Caixinhas',
        description:
          'Guardar tira da conta e põe na caixinha; resgatar faz o caminho de volta. Não contam como despesa.',
      },
      {
        title: 'Cartão de crédito',
        description:
          'A compra entra na fatura e não mexe em nenhuma conta. Só o pagamento da fatura debita o saldo.',
      },
      {
        title: 'Fatura fechada e aberta',
        description:
          'A fechada é a que você paga agora. A aberta ainda recebe compras até o dia do fechamento.',
      },
    ]}
    note="Excluir conta, caixinha ou cartão nunca apaga lançamentos do extrato."
  />
);
