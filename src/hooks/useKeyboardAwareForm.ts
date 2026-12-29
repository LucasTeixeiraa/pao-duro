import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  HostInstance,
  Keyboard,
  KeyboardEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollViewInstance,
  TextInput,
} from 'react-native';
import { isWeb } from '../constants/platform';
import { spacing } from '../theme/spacing';

/** Folga entre o campo focado e a borda de cima do teclado/rodapé. */
const FOCUS_MARGIN = spacing[8];
/** Espera o layout assentar (inset aplicado) antes de medir o campo. */
const SETTLE_MS = 120;

/**
 * Formulário que convive com o teclado (Android edge-to-edge e iOS):
 * - `keyboardInset`: quanto o teclado cobre do contêiner (número).
 * - `keyboardInsetAnim`: o mesmo valor animado; use como paddingBottom de um
 *   Animated.View. Ao fechar o teclado ele desce aos poucos, então o ScrollView
 *   (mesmo rolado até o fim) acompanha suavemente em vez de pular.
 * - Ao abrir o teclado ou focar outro campo, rola o ScrollView até o campo focado
 *   (ou até o início, se o foco for do campo do topo: `scrollToTop`).
 */
export function useKeyboardAwareForm() {
  const containerRef = useRef<HostInstance>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const offsetRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Campo do topo do formulário (ex.: o valor) que está com o foco, se houver */
  const topInputRef = useRef<HostInstance | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [insetAnim] = useState(() => new Animated.Value(0));

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetRef.current = e.nativeEvent.contentOffset.y;
  }, []);

  const scrollToFocusedNow = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput();
    const scroll = scrollRef.current;
    const scrollNode = scroll?.getNativeScrollRef();
    if (!input || !scroll || !scrollNode) return;
    input.measureInWindow((_x, inputY, _w, inputH) => {
      scrollNode.measureInWindow((_sx, scrollY, _sw, scrollH) => {
        const visibleTop = scrollY + FOCUS_MARGIN;
        const visibleBottom = scrollY + scrollH - FOCUS_MARGIN;
        let delta = 0;
        if (inputY + inputH > visibleBottom) delta = inputY + inputH - visibleBottom;
        else if (inputY < visibleTop) delta = inputY - visibleTop;
        if (delta !== 0) {
          scroll.scrollTo({ y: Math.max(0, offsetRef.current + delta), animated: true });
        }
      });
    });
  }, []);

  /** Rola até o campo focado depois que o layout assentar. Use no onFocus dos campos. */
  const scrollToFocused = useCallback(() => {
    // O navegador já leva o campo focado para a parte visível
    if (isWeb) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      // O campo do topo ainda tem o foco: mantém o início à vista. Medir aqui
      // erraria, porque o cabeçalho encolhe quando o teclado abre.
      const input = TextInput.State.currentlyFocusedInput();
      if (input && input === topInputRef.current) {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      } else {
        scrollToFocusedNow();
      }
    }, SETTLE_MS);
  }, [scrollToFocusedNow]);

  /**
   * Use no onFocus do primeiro campo (o valor): rola até o início do formulário
   * e o mantém lá quando o teclado abrir.
   */
  const scrollToTop = useCallback(() => {
    if (isWeb) return;
    topInputRef.current = TextInput.State.currentlyFocusedInput() ?? null;
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    scrollToFocused();
  }, [scrollToFocused]);

  useEffect(() => {
    const onShow = (e: KeyboardEvent) => {
      setKeyboardVisible(true);
      const keyboardTop = e.endCoordinates.screenY;
      containerRef.current?.measureInWindow((_x, y, _w, height) => {
        // Se o sistema já redimensionou a janela, o teclado não cobre nada
        const inset = Math.max(0, y + height - keyboardTop);
        insetAnim.stopAnimation();
        insetAnim.setValue(inset);
        setKeyboardInset(inset);
        scrollToFocused();
      });
    };
    const onHide = () => {
      setKeyboardVisible(false);
      setKeyboardInset(0);
      // Devolve o espaço aos poucos: rolado até o fim, o conteúdo desce junto, sem pulo
      Animated.timing(insetAnim, {
        toValue: 0,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    };
    const show = Keyboard.addListener('keyboardDidShow', onShow);
    const hide = Keyboard.addListener('keyboardDidHide', onHide);
    return () => {
      show.remove();
      hide.remove();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [scrollToFocused, insetAnim]);

  return {
    containerRef,
    scrollRef,
    onScroll,
    keyboardVisible,
    keyboardInset,
    keyboardInsetAnim: insetAnim,
    scrollToFocused,
    scrollToTop,
  };
}

export type KeyboardAwareForm = ReturnType<typeof useKeyboardAwareForm>;
