import React, { useEffect, useState } from 'react';
import { Alert, AppState, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  canPinWidgets,
  configureWidget,
  getDefaultWidgetBackground,
  hasSystemWidgetColors,
  pinWidget,
  placedWidgets,
  setDefaultWidgetBackground,
  WidgetBackground,
  WidgetKind,
} from '../../../modules/home-widgets';
import { useFinancial } from '../../context/FinancialContext';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button, Card, Chip, ModalSheet } from '../ui';

const WIDGETS: {
  kind: WidgetKind;
  title: string;
  description: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
}[] = [
  { kind: 'today', title: 'Para gastar hoje', description: 'Quanto dá para gastar por dia', icon: 'wallet-outline', color: colors.income },
  { kind: 'launch', title: 'Lançar rápido', description: 'De um botão só a todos os atalhos', icon: 'add-circle-outline', color: colors.primary },
  { kind: 'accounts', title: 'Saldo das contas', description: 'Uma ou várias, conforme o tamanho', icon: 'business-outline', color: colors.primary },
  { kind: 'month', title: 'Resumo do mês', description: 'Ganhou, gastou e o saldo', icon: 'stats-chart-outline', color: colors.income },
  { kind: 'bills', title: 'Próximas contas', description: 'O que está para vencer', icon: 'calendar-outline', color: colors.warning },
  { kind: 'cards', title: 'Faturas dos cartões', description: 'Valor, vencimento e limite usado', icon: 'card-outline', color: colors.warning },
  { kind: 'budgets', title: 'Tetos do mês', description: 'As categorias mais perto do limite', icon: 'speedometer-outline', color: colors.expense },
  { kind: 'vaults', title: 'Caixinhas', description: 'Quanto juntou e quanto falta', icon: 'file-tray-full-outline', color: colors.income },
  { kind: 'house', title: 'Orçamento da casa', description: 'Quanto resta do que vocês combinaram', icon: 'home-outline', color: colors.coupleLight },
  { kind: 'panel', title: 'Painel', description: 'Saldo, mês, contas e lançar, num só', icon: 'grid-outline', color: colors.primary },
];

const BACKGROUNDS: { key: WidgetBackground; label: string }[] = [
  { key: 'app', label: 'Cinza do app' },
  { key: 'black', label: 'Preto' },
  { key: 'clear', label: 'Transparente' },
  { key: 'system', label: 'Cores do sistema' },
];

const HOW_TO_ADD = 'Segure um espaço vazio da tela inicial, toque em Widgets e procure Pão Duro.';

/** Ajustes › Widgets na tela inicial: aparência de todos, ajuste de cada um e a galeria. */
export const WidgetsSheet: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const { isSharedAccountActive } = useFinancial();
  const [placed, setPlaced] = useState(placedWidgets);
  const [background, setBackground] = useState(getDefaultWidgetBackground);
  const canPin = canPinWidgets();

  // Adicionar, remover e personalizar acontecem fora desta tela: relê ao voltar
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setPlaced(placedWidgets());
    });
    return () => sub.remove();
  }, []);

  const add = (kind: WidgetKind) => {
    if (!pinWidget(kind)) Alert.alert('Não foi possível adicionar', HOW_TO_ADD);
  };
  const pickBackground = (next: WidgetBackground) => {
    setBackground(next);
    setDefaultWidgetBackground(next);
  };
  const gallery = WIDGETS.filter((w) => w.kind !== 'house' || isSharedAccountActive);

  return (
    <ModalSheet visible={visible} onClose={onClose} title="Widgets" subtitle="O app na tela inicial do celular">
      <View style={styles.content}>
        <View style={styles.section}>
          <Text style={styles.heading}>Fundo dos widgets</Text>
          <View style={styles.chips}>
            {BACKGROUNDS.filter((b) => b.key !== 'system' || hasSystemWidgetColors).map((b) => (
              <Chip key={b.key} label={b.label} selected={background === b.key} onPress={() => pickBackground(b.key)} />
            ))}
          </View>
          <Text style={styles.caption}>O preto se mistura com a tela AMOLED. Widgets com ajuste próprio não mudam.</Text>
        </View>

        {placed.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Na sua tela inicial</Text>
            <Card variant="default" padding="none">
              {placed.map((widget, index) => {
                const info = WIDGETS.find((w) => w.kind === widget.kind);
                if (!info) return null;
                return (
                  <WidgetRow
                    key={widget.id}
                    info={info}
                    caption={widget.custom ? 'Ajuste próprio' : 'Segue a aparência padrão'}
                    divider={index > 0}
                    action="Personalizar"
                    onPress={() => configureWidget(widget.id)}
                  />
                );
              })}
            </Card>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.heading}>Adicionar</Text>
          <Card variant="default" padding="none">
            {gallery.map((info, index) => (
              <WidgetRow
                key={info.kind}
                info={info}
                caption={info.description}
                divider={index > 0}
                action={canPin ? 'Adicionar' : undefined}
                onPress={() => add(info.kind)}
              />
            ))}
          </Card>
        </View>
        <Text style={styles.caption}>
          {canPin ? '' : `${HOW_TO_ADD} `}
          Segure um widget e arraste as bordas: ele mostra mais ou menos coisas conforme o tamanho. Com “Ocultar
          valores” ligado, os widgets também escondem os números.
        </Text>
      </View>
    </ModalSheet>
  );
};

const WidgetRow: React.FC<{
  info: (typeof WIDGETS)[number];
  caption: string;
  divider: boolean;
  action?: string;
  onPress: () => void;
}> = ({ info, caption, divider, action, onPress }) => (
  <View style={[styles.row, divider && styles.divider]}>
    <View style={[styles.icon, { backgroundColor: withAlpha(info.color, 0.16) }]}>
      <Ionicons name={info.icon} size={layout.iconMd} color={info.color} />
    </View>
    <View style={styles.flex}>
      <Text style={styles.title}>{info.title}</Text>
      <Text style={styles.caption}>{caption}</Text>
    </View>
    {action ? (
      <Button
        label={action}
        variant="secondary"
        size="sm"
        accessibilityLabel={`${action} o widget ${info.title}`}
        onPress={onPress}
      />
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  content: { gap: spacing[10], paddingBottom: spacing[6] },
  section: { gap: spacing[5] },
  heading: { ...typography.text.cardTitle, color: colors.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[6],
    paddingHorizontal: spacing[7],
    paddingVertical: spacing[5],
    minHeight: layout.rowMinHeight,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  icon: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  title: { ...typography.text.cardTitle, color: colors.textPrimary },
  caption: { ...typography.text.caption, color: colors.textSecondary },
});
