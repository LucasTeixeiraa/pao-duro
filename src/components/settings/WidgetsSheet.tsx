import React, { useEffect, useState } from 'react';
import { Alert, AppState, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { canPinWidgets, pinWidget, placedWidgets, WidgetKind } from '../../../modules/home-widgets';
import { useFinancial } from '../../context/FinancialContext';
import { colors, withAlpha } from '../../theme/colors';
import { layout, radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { Button, Card, ModalSheet } from '../ui';

const WIDGETS: {
  kind: WidgetKind;
  title: string;
  description: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
}[] = [
  { kind: 'today', title: 'Para gastar hoje', description: 'Quanto dá para gastar por dia', icon: 'wallet-outline', color: colors.income },
  { kind: 'launch', title: 'Lançar rápido', description: 'Despesa, voz ou foto do cupom', icon: 'add-circle-outline', color: colors.primary },
  { kind: 'bills', title: 'Próximas contas', description: 'O que está para vencer', icon: 'calendar-outline', color: colors.warning },
  { kind: 'house', title: 'Orçamento da casa', description: 'Quanto resta do que vocês combinaram', icon: 'home-outline', color: colors.coupleLight },
];

/** Ajustes › Widgets na tela inicial. */
export const WidgetsSheet: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const { isSharedAccountActive } = useFinancial();
  const [placed, setPlaced] = useState(placedWidgets);
  const canPin = canPinWidgets();

  // O launcher confirma fora do app: relê ao voltar
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setPlaced(placedWidgets());
    });
    return () => sub.remove();
  }, []);

  const add = (kind: WidgetKind) => {
    if (!pinWidget(kind)) {
      Alert.alert('Não foi possível adicionar', 'Segure um espaço vazio da tela inicial, toque em Widgets e procure Pão Duro.');
    }
  };

  return (
    <ModalSheet visible={visible} onClose={onClose} title="Widgets" subtitle="O app na tela inicial do celular">
      <View style={styles.content}>
        <Card variant="default" padding="none">
          {WIDGETS.filter((w) => w.kind !== 'house' || isSharedAccountActive).map((w, index) => (
            <View key={w.kind} style={[styles.row, index > 0 && styles.divider]}>
              <View style={[styles.icon, { backgroundColor: withAlpha(w.color, 0.16) }]}>
                <Ionicons name={w.icon} size={layout.iconMd} color={w.color} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.title}>{w.title}</Text>
                <Text style={styles.caption}>{placed[w.kind] ? 'Já está na tela inicial' : w.description}</Text>
              </View>
              {canPin ? (
                <Button
                  label="Adicionar"
                  variant="secondary"
                  size="sm"
                  accessibilityLabel={`Adicionar o widget ${w.title}`}
                  onPress={() => add(w.kind)}
                />
              ) : null}
            </View>
          ))}
        </Card>
        <Text style={styles.caption}>
          {canPin ? '' : 'Segure um espaço vazio da tela inicial, toque em Widgets e procure Pão Duro. '}
          Com “Ocultar valores” ligado, os widgets também escondem os números.
        </Text>
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  content: { gap: spacing[6] },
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
