import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { isWeb } from '../../constants/platform';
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
    title: 'Backup e restauração',
    subtitle: 'O que é salvo, onde e como voltar',
    steps: [
      isWeb
        ? {
            title: 'Só neste navegador',
            description:
              'Seus dados não vão para nenhum servidor. Limpar os dados do navegador apaga tudo: o arquivo de backup é a sua segurança.',
          }
        : {
            title: 'No seu Google Drive',
            description:
              'O app cria a pasta "Pão Duro Backups" e só enxerga os arquivos dela. Nada passa por outro servidor.',
          },
      {
        title: 'Num arquivo',
        description:
          'O mesmo backup, para guardar onde quiser. Ele não tem senha: quem abrir o arquivo vê seus dados.',
      },
      {
        title: isWeb ? 'Trocar de aparelho' : 'Trocar de celular',
        description: isWeb
          ? 'Leve o arquivo e toque em "Restaurar". O mesmo arquivo serve no app Android e na versão web.'
          : 'No aparelho novo, conecte a mesma conta Google (ou leve o arquivo) e toque em "Restaurar".',
      },
    ],
    note: isWeb ? undefined : 'As fotos dos comprovantes ficam só no aparelho e não entram no backup.',
  },

  coupleSync: {
    title: 'Como usar a dois',
    subtitle: 'Dois aparelhos, cada um com o seu app',
    steps: [
      {
        title: 'Escolha como a casa funciona',
        description:
          'Cada um com a sua renda: vocês dividem os gastos em comum e acertam depois. Uma renda só: o dinheiro é da casa, sem dívida nem acerto.',
      },
      {
        title: 'Conecte os aparelhos',
        description:
          'Um cria o convite e o outro lê o QR Code (ou cola o código) em Ajustes › Conexão entre vocês.',
      },
      {
        title: 'Lance normalmente',
        description:
          'Só o que você marcar como despesa dividida ou gasto da casa vai para o outro aparelho. O resto é só seu.',
      },
      {
        title: 'Sincronize',
        description:
          isWeb
            ? 'Em Planejar › A Dois: um envia o arquivo por mensagem e o outro recebe.'
            : 'Em Planejar › A Dois: pelo Drive, se os dois usam a mesma conta Google, ou enviando o arquivo por mensagem.',
      },
    ],
    note: 'O que vocês trocam vai cifrado: só os dois aparelhos conseguem ler.',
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
