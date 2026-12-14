import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { ModalSheet } from './ui/ModalSheet';
import { colors } from '../theme/colors';

interface QuickLaunchSheetProps {
  visible: boolean;
  onClose: () => void;
  onSelectAction?: (action: 'despesa' | 'receita' | 'transferencia' | 'comprovante') => void;
}

interface QuickActionItem {
  id: 'despesa' | 'receita' | 'transferencia' | 'comprovante';
  title: string;
  subtitle: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  bgTint: string;
}

const QUICK_ACTIONS: QuickActionItem[] = [
  {
    id: 'despesa',
    title: 'Nova Despesa',
    subtitle: 'Lançamento rápido do dia a dia',
    icon: 'arrow-down-circle',
    color: colors.expense,
    bgTint: colors.expenseSoft,
  },
  {
    id: 'receita',
    title: 'Nova Receita',
    subtitle: 'Entrada de salário, rendimentos ou pix',
    icon: 'arrow-up-circle',
    color: colors.income,
    bgTint: colors.incomeSoft,
  },
  {
    id: 'transferencia',
    title: 'Transferir / Caixinha',
    subtitle: 'Movimentar entre contas ou guardar',
    icon: 'swap-horizontal',
    color: colors.secondary,
    bgTint: colors.secondarySoft,
  },
  {
    id: 'comprovante',
    title: 'Ler Comprovante',
    subtitle: 'Fotografar nota ou cupom fiscal',
    icon: 'camera',
    color: colors.couple,
    bgTint: colors.coupleSoft,
  },
];

const LAUNCH_MODE = {
  despesa: 'despesa_variavel',
  receita: 'receita',
  transferencia: 'transferencia_interna',
} as const;

/** `t` muda a cada toque para a tela Lançar reagir mesmo ao repetir a mesma opção. */
function launchParams(action: keyof typeof LAUNCH_MODE) {
  return { initialClassification: LAUNCH_MODE[action], t: String(Date.now()) };
}

export const QuickLaunchSheet: React.FC<QuickLaunchSheetProps> = ({
  visible,
  onClose,
  onSelectAction,
}) => {
  const router = useRouter();

  const handleAction = (item: QuickActionItem) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onClose();

    if (onSelectAction) {
      onSelectAction(item.id);
      return;
    }

    if (item.id === 'comprovante') {
      router.push('/scanner');
    } else {
      router.push({ pathname: '/(tabs)', params: launchParams(item.id) });
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Ações rápidas"
      subtitle="Escolha o tipo de operação para iniciar imediatamente"
      scrollable={false}
    >
      <View style={styles.grid}>
        {QUICK_ACTIONS.map((action) => (
          <TouchableOpacity
            key={action.id}
            style={styles.card}
            activeOpacity={0.75}
            onPress={() => handleAction(action)}
            accessibilityRole="button"
            accessibilityLabel={action.title}
          >
            <View
              style={[
                styles.iconBox,
                { backgroundColor: action.bgTint, borderColor: `${action.color}30` },
              ]}
            >
              <Ionicons name={action.icon} size={26} color={action.color} />
            </View>

            <View style={styles.textContainer}>
              <Text style={styles.title}>{action.title}</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {action.subtitle}
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={18}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        ))}
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  grid: {
    paddingHorizontal: 16,
    paddingBottom: 20,
    gap: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.borderGlass,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 14,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContainer: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textSecondary,
  },
});

export default QuickLaunchSheet;
