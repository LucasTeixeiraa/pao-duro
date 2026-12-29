import React, { useCallback } from 'react';
import {
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import type { KeyboardAwareForm } from '../../hooks/useKeyboardAwareForm';
import { DIALOG_WIDTH } from '../../theme/breakpoints';
import { colors } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { AppLockCover } from './AppLockCover';

export interface ModalSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  scrollable?: boolean;
  /**
   * Folha num passo interno (ex.: escolher a categoria): mostra a seta e faz o Voltar do
   * Android retornar ao passo anterior em vez de fechar a folha.
   */
  onBack?: () => void;
  /** Ocupa a altura máxima (listas longas, para não mudar de tamanho ao buscar) */
  tall?: boolean;
  /** Botões sempre à vista abaixo do conteúdo rolável (Salvar, Excluir…) */
  footer?: React.ReactNode;
  /** Formulário longo (`useKeyboardAwareForm`): a folha rola até o campo focado */
  form?: KeyboardAwareForm;
  /** Trava a rolagem enquanto um item é arrastado */
  scrollEnabled?: boolean;
}

/** Folha que sobe de baixo no celular; em telas largas, um diálogo no centro. */
export const ModalSheet: React.FC<ModalSheetProps> = ({
  visible,
  onClose,
  title,
  subtitle,
  children,
  contentStyle,
  scrollable = true,
  onBack,
  tall = false,
  footer,
  form,
  scrollEnabled,
}) => {
  const { containerRef, scrollRef, onScroll, keyboardInsetAnim } = form ?? {};
  const isDialog = useBreakpoint() !== 'compact';
  const container = [styles.keyboardContainer, isDialog && styles.dialogContainer];
  // Voltar/ESC com o teclado aberto só fecha o teclado (não perde o que foi digitado)
  const handleRequestClose = useCallback(() => {
    if (Keyboard.isVisible()) {
      Keyboard.dismiss();
      return;
    }
    if (onBack) onBack();
    else onClose();
  }, [onClose, onBack]);

  const sheet = (
    <>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Fechar janela modal"
      />

      <View style={[styles.sheetContainer, tall && styles.tall, isDialog && styles.dialog]}>
        {isDialog ? null : <View style={styles.handleBar} />}

        <View style={styles.headerRow}>
          {onBack ? (
            <TouchableOpacity
              style={styles.backButton}
              onPress={onBack}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Voltar"
            >
              <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          ) : null}
          <View style={styles.headerTextContainer}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={styles.subtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>

          <TouchableOpacity
            style={styles.closeButton}
            onPress={onClose}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Fechar"
          >
            <Ionicons name="close" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {scrollable ? (
          <ScrollView
            ref={scrollRef}
            onScroll={onScroll}
            scrollEventThrottle={32}
            scrollEnabled={scrollEnabled}
            style={styles.scroll}
            contentContainerStyle={[styles.scrollContent, contentStyle]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.staticContent, tall && styles.fill, contentStyle]}>{children}</View>
        )}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </View>
    </>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isDialog ? 'fade' : 'slide'}
      onRequestClose={handleRequestClose}
      statusBarTranslucent
    >
      {/* O Modal abre outra janela: precisa da própria raiz de gestos para arrastar itens */}
      <GestureHandlerRootView style={styles.fill}>
        {/* Dentro do Modal o Android não redimensiona a janela (edge-to-edge): a folha sobe com padding */}
        {keyboardInsetAnim ? (
          <Animated.View
            ref={containerRef}
            style={[container, { paddingBottom: keyboardInsetAnim }]}
          >
            {sheet}
          </Animated.View>
        ) : (
          <KeyboardAvoidingView behavior="padding" style={container}>
            {sheet}
          </KeyboardAvoidingView>
        )}
        <AppLockCover />
      </GestureHandlerRootView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.overlay,
  },
  sheetContainer: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius['2xl'],
    borderTopRightRadius: radius['2xl'],
    borderTopWidth: 1,
    borderColor: colors.border,
    maxHeight: '88%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 24,
  },
  tall: {
    height: '88%',
  },
  dialogContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  dialog: {
    width: '100%',
    maxWidth: DIALOG_WIDTH,
    borderRadius: radius['2xl'],
    borderWidth: 1,
  },
  fill: {
    flex: 1,
  },
  // Encolhe para o rodapé nunca sair da tela
  scroll: {
    flexShrink: 1,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing[5],
    paddingHorizontal: spacing[8],
    paddingTop: spacing[6],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  backButton: {
    width: 48,
    height: 48,
    marginLeft: -spacing[6],
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.borderLight,
    alignSelf: 'center',
    marginTop: spacing[4],
    marginBottom: spacing[2],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[10],
    paddingVertical: spacing[6],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTextContainer: {
    flex: 1,
    marginRight: spacing[6],
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
    fontWeight: '500',
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  scrollContent: {
    padding: spacing[10],
  },
  staticContent: {
    padding: spacing[10],
    flexShrink: 1,
  },
});
