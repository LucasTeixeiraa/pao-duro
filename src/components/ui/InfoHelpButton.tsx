import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '../../theme/colors';
import { ModalSheet } from './ModalSheet';

export interface InfoHelpStep {
  title?: string;
  description: string;
}

export interface InfoHelpButtonProps {
  title: string;
  subtitle?: string;
  steps?: (string | InfoHelpStep)[];
  note?: string;
  children?: React.ReactNode;
  size?: number;
  /** Modo controlado: quando informado, o botão `?` não é renderizado e a folha abre por fora (ex.: menu `⋯`). */
  visible?: boolean;
  onClose?: () => void;
}

/**
 * Presets determinísticos de ajuda para os 3 cenários chave do Nexo Financial
 */
export const InfoHelpPresets = {
  googleDriveBackup: {
    title: 'Backup Seguro no Google Drive',
    subtitle: 'Como salvar e restaurar seus dados com total privacidade',
    steps: [
      {
        title: 'Pasta Exclusiva Visível',
        description:
          'O Pão Duro cria a pasta "Pão Duro Backups" diretamente no seu Google Drive usando o escopo restrito drive.file.',
      },
      {
        title: 'Privacidade Total & Local-First',
        description:
          'Seus dados trafegam direto entre o seu celular e o seu Drive. Nenhuma informação financeira passa por servidores terceiros.',
      },
      {
        title: 'Restauração Instantânea',
        description:
          'Em novos celulares, basta conectar o mesmo Google Drive e tocar em "Restaurar" para recarregar contas, transações e caixinhas.',
      },
    ],
    note: 'Imagens de comprovantes físicos são salvas apenas localmente no celular para manter o backup leve e instantâneo.',
  },

  coupleSync: {
    title: 'A Dois: rateio e acerto',
    subtitle: 'Sincronização E2EE offline-first e acerto mensal',
    steps: [
      {
        title: 'Pareamento por QR Code',
        description:
          'Aponte a câmera para parear ambos os aparelhos com uma chave de criptografia simétrica de ponta a ponta.',
      },
      {
        title: 'Dividir uma despesa',
        description:
          'Ao lançar uma despesa, ative "Dividir esta despesa". O percentual vem preenchido pela proporção das rendas do mês e pode ser editado.',
      },
      {
        title: 'Cálculo Ponderado em Centavos',
        description:
          'O sistema calcula a divisão justa pela renda mensal usando a Regra do Resto, sem perda de centavos.',
      },
      {
        title: 'Liquidação com 1 Toque',
        description:
          'No final do mês, "Fechar Mês e Liquidar Acerto" calcula o saldo líquido exato e gera a transação de ajuste.',
      },
    ],
    note: 'Sincronização com arquivos separados por usuário (userA/userB) previne conflitos mesmo sem internet.',
  },

  oneTouchLinking: {
    title: 'Vínculo 1-Toque (Contas & Carteiras)',
    subtitle: 'Débito automático no saldo livre da conta certa',
    steps: [
      {
        title: 'Método ➔ Conta Bancária',
        description:
          'Cada forma de pagamento (PIX Nubank, Cartão Débito Itaú, Vale VA) é vinculada diretamente à sua respectiva conta.',
      },
      {
        title: 'Lançamento sem Redundância',
        description:
          'Ao escolher a forma de pagamento no Command Pad, a conta certa é selecionada automaticamente.',
      },
      {
        title: 'Caixinhas & Cofrinhos',
        description:
          'Ao guardar ou resgatar dinheiro de uma meta/caixinha, o saldo da conta vinculada é atualizado atomicamente.',
      },
    ],
    note: 'Ao excluir uma caixinha, qualquer saldo guardado é devolvido automaticamente para a sua conta principal.',
  },
};

export const InfoHelpButton: React.FC<InfoHelpButtonProps> = ({
  title,
  subtitle = 'Como funciona e como configurar',
  steps = [],
  note,
  children,
  size = 20,
  visible,
  onClose,
}) => {
  const [internalVisible, setInternalVisible] = useState(false);
  const isControlled = visible !== undefined;
  const modalVisible = isControlled ? visible : internalVisible;
  const handleClose = () => (isControlled ? onClose?.() : setInternalVisible(false));

  const handleOpen = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setInternalVisible(true);
  };

  return (
    <>
      {isControlled ? null : (
        <TouchableOpacity
          style={styles.triggerBtn}
          onPress={handleOpen}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={`Ajuda sobre ${title}`}
        >
          <Ionicons name="help-circle-outline" size={size} color={colors.primaryLight} />
        </TouchableOpacity>
      )}

      <ModalSheet
        visible={modalVisible}
        onClose={handleClose}
        title={title}
        subtitle={subtitle}
        scrollable
      >
        <View style={styles.content}>
          {steps.length > 0 && (
            <View style={styles.stepsContainer}>
              {steps.map((step, idx) => {
                const isObj = typeof step === 'object';
                const stepTitle = isObj ? step.title : undefined;
                const stepDesc = isObj ? step.description : step;

                return (
                  <View key={idx} style={styles.stepRow}>
                    <View style={styles.stepBadge}>
                      <Text style={styles.stepBadgeText}>{idx + 1}</Text>
                    </View>
                    <View style={styles.stepTextContainer}>
                      {stepTitle ? (
                        <Text style={styles.stepTitle}>{stepTitle}</Text>
                      ) : null}
                      <Text style={styles.stepDesc}>{stepDesc}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {children}

          {note ? (
            <View style={styles.noteBox}>
              <Ionicons name="information-circle" size={18} color={colors.primaryLight} />
              <Text style={styles.noteText}>{note}</Text>
            </View>
          ) : null}
        </View>
      </ModalSheet>
    </>
  );
};

const styles = StyleSheet.create({
  triggerBtn: {
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  stepsContainer: {
    gap: 16,
    marginBottom: 20,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: `${colors.primary}20`,
    borderWidth: 1,
    borderColor: `${colors.primary}40`,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stepBadgeText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  stepTextContainer: {
    flex: 1,
  },
  stepTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  stepDesc: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.borderGlass,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    marginTop: 8,
  },
  noteText: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 16,
  },
});

export default InfoHelpButton;
