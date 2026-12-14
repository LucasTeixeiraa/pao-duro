import React, { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useFinancial } from '../../context/FinancialContext';
import { colors } from '../../theme/colors';
import { DashboardPeriodFilterBar } from '../DashboardPeriodFilter';
import { generateMonthlyReportHTML, printAndShareReport } from '../MonthlyReportPDF';
import { OptionPickerModal, PickerOption } from '../OptionPickerModal';
import { IconButton, InfoHelpButton } from '../ui';

type MenuAction = 'calendar' | 'pdf' | 'import' | 'help';

const MENU_OPTIONS: PickerOption[] = [
  { value: 'calendar', label: 'Calendário de contas', icon: 'calendar-outline', iconFamily: 'ionicons', color: colors.secondary },
  { value: 'pdf', label: 'Relatório em PDF', subtitle: 'Resumo do período selecionado', icon: 'document-text-outline', iconFamily: 'ionicons', color: colors.primary },
  { value: 'import', label: 'Importar extrato', subtitle: 'OFX/CSV do banco', icon: 'cloud-upload-outline', iconFamily: 'ionicons', color: colors.vault },
  { value: 'help', label: 'Como ler o Início', icon: 'help-circle-outline', iconFamily: 'ionicons', color: colors.primaryLight },
];

// Espera a folha do menu fechar antes de abrir outra (dois Modals ao mesmo tempo falham no Android)
const MENU_CLOSE_DELAY_MS = 300;

/** Filtro de período do Início, em largura total (seletor de mês + recortes rápidos). */
export const HomeToolbar: React.FC = () => {
  const { dashboardPeriod, setDashboardPeriodPreset } = useFinancial();
  return <DashboardPeriodFilterBar period={dashboardPeriod} onSelectPreset={setDashboardPeriodPreset} />;
};

/**
 * Menu `⋯` do Início: Calendário, PDF, Importar e ajuda (`?`) num só botão,
 * para o cabeçalho ficar com Nuvem, Olho e Ajustes.
 */
export const HomeQuickActions: React.FC = () => {
  const router = useRouter();
  const [menuVisible, setMenuVisible] = useState(false);
  const [helpVisible, setHelpVisible] = useState(false);
  const pendingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (pendingRef.current) clearTimeout(pendingRef.current);
  }, []);
  const {
    dashboardPeriod,
    selectedMonthSummary,
    selectedMonthTransactions,
    selectedMonthCategoryExpenses,
    isSharedAccountActive,
  } = useFinancial();
  const [isExporting, setIsExporting] = useState(false);

  const handleExportPDF = async () => {
    setIsExporting(true);
    try {
      const html = generateMonthlyReportHTML(
        selectedMonthSummary,
        selectedMonthTransactions,
        selectedMonthCategoryExpenses,
        dashboardPeriod.label
      );
      await printAndShareReport(html);
    } catch {
      Alert.alert('Não foi possível gerar o relatório', 'Tente novamente.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleMenuSelect = (option: PickerOption) => {
    const action = option.value as MenuAction;
    if (action === 'calendar') {
      router.push('/calendar');
      return;
    }
    if (action === 'import') {
      router.push('/import');
      return;
    }
    pendingRef.current = setTimeout(() => {
      if (action === 'pdf') void handleExportPDF();
      else setHelpVisible(true);
    }, MENU_CLOSE_DELAY_MS);
  };

  return (
    <>
      <IconButton
        icon="ellipsis-horizontal"
        style={styles.compact}
        hitSlop={6}
        color={colors.textSecondary}
        loading={isExporting}
        onPress={() => setMenuVisible(true)}
        accessibilityLabel="Mais ações: calendário, relatório, importar e ajuda"
      />
      <OptionPickerModal
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        title="Mais ações"
        options={MENU_OPTIONS}
        searchable={false}
        hideSelectionIndicator
        onSelect={handleMenuSelect}
      />
      <InfoHelpButton
        visible={helpVisible}
        onClose={() => setHelpVisible(false)}
        title="Como ler o Início"
        subtitle="De onde vem cada número"
        steps={[
          {
            title: 'Saldo total em contas',
            description:
              'Soma das contas ativas (corrente, vale e dinheiro). Caixinhas e investimentos ficam de fora.',
          },
          {
            title: 'No crédito',
            description:
              'Compras no cartão no período. Elas não mexem no saldo das contas: só o pagamento da fatura debita.',
          },
          {
            title: 'Para gastar hoje',
            description:
              'O que sobra do orçamento do mês dividido pelos dias que faltam.',
          },
          ...(isSharedAccountActive
            ? [
                {
                  title: 'Minha parte',
                  description:
                    'Nas despesas divididas com a outra pessoa, conta só a sua fatia do rateio.',
                },
              ]
            : []),
        ]}
        note="Nos lançamentos, deslize para a direita para repetir hoje e para a esquerda para editar ou excluir."
      />
    </>
  );
};

const COMPACT = 36;

const styles = StyleSheet.create({
  compact: {
    width: COMPACT,
    height: COMPACT,
    borderRadius: COMPACT / 2,
  },
});
