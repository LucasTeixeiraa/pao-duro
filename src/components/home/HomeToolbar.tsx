import React from 'react';
import { useFinancial } from '../../context/FinancialContext';
import { DashboardPeriodFilterBar } from '../DashboardPeriodFilter';
import { InfoHelpButton } from '../ui';

/** Filtro de período do Início, em largura total (seletor de mês + recortes rápidos). */
export const HomeToolbar: React.FC = () => {
  const { dashboardPeriod, setDashboardPeriodPreset } = useFinancial();
  return <DashboardPeriodFilterBar period={dashboardPeriod} onSelectPreset={setDashboardPeriodPreset} />;
};

/** `?` do cartão de saldo: de onde vem cada número do Início. */
export const HomeHelpButton: React.FC = () => {
  const { isSharedAccountActive } = useFinancial();
  return (
    <InfoHelpButton
      title="Como ler o Início"
      subtitle="De onde vem cada número"
      steps={[
        {
          title: 'Saldo total em contas',
          description: 'Soma das contas ativas (corrente, vale e dinheiro). Caixinhas e investimentos ficam de fora.',
        },
        {
          title: 'No crédito',
          description:
            'Compras no cartão no período. Elas não mexem no saldo das contas: só o pagamento da fatura debita.',
        },
        {
          title: 'Para gastar hoje',
          description: 'O que sobra do orçamento do mês dividido pelos dias que faltam.',
        },
        {
          title: 'Previsão',
          description:
            'O resultado do mês soma o ritmo dos seus gastos e as fixas a pagar. O menor saldo olha 60 dias à frente, com contas, faturas e receitas que se repetem.',
        },
        ...(isSharedAccountActive
          ? [
              {
                title: 'Minha parte',
                description: 'Nas despesas divididas com a outra pessoa, conta só a sua fatia do rateio.',
              },
            ]
          : []),
      ]}
      note="Nos lançamentos, deslize para a direita para repetir hoje e para a esquerda para editar ou excluir."
    />
  );
};
