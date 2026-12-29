import React, { useId } from 'react';
import { StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  LinearGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { colors } from '../../theme/colors';

export interface AppLogoProps {
  size?: number;
  showWordmark?: boolean;
  wordmarkStyle?: TextStyle;
  containerStyle?: ViewStyle;
  /** `icon`: só o símbolo · `badge`: símbolo sobre fundo escuro arredondado · `full`: igual a `icon` */
  variant?: 'full' | 'icon' | 'badge';
}

/**
 * AppLogo — identidade vetorial do "Pão Duro".
 * Uma fatia de pão que funciona como cofrinho: fenda no topo e uma moeda entrando.
 * Mesma geometria do ícone em assets/icon.png.
 */
export const AppLogo: React.FC<AppLogoProps> = ({
  size = 36,
  showWordmark = false,
  wordmarkStyle,
  containerStyle,
  variant = 'icon',
}) => {
  const isBadge = variant === 'badge';
  // Na web os ids valem para a página toda: repetidos, o logo de uma tela escondida apagava os outros
  const id = useId().replace(/\W/g, '');
  const crust = `paoCrosta${id}`;
  const coinClip = `paoMoedaCorte${id}`;

  return (
    <View style={[styles.wrapper, containerStyle]}>
      <Svg
        width={size}
        height={size}
        // Sem o fundo, corta a margem para o símbolo ocupar a área toda
        viewBox={isBadge ? '0 0 100 100' : '16 16 68 68'}
        fill="none"
        accessibilityLabel="Logo Pão Duro"
      >
        <Defs>
          <LinearGradient id={crust} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={colors.brandLight} />
            <Stop offset="50%" stopColor={colors.brand} />
            <Stop offset="100%" stopColor={colors.brandDark} />
          </LinearGradient>
          {/* A moeda some abaixo da linha da fenda */}
          <ClipPath id={coinClip}>
            <Rect x="0" y="0" width="100" height="41.4" />
          </ClipPath>
        </Defs>

        {isBadge && (
          <Rect
            x="2"
            y="2"
            width="96"
            height="96"
            rx="24"
            fill={colors.background}
            stroke={colors.border}
            strokeWidth="2"
          />
        )}

        {/* Pão: copa + corpo + miolo */}
        <Rect x="21.7" y="33.4" width="56.6" height="19.5" rx="9.75" fill={`url(#${crust})`} />
        <Rect x="26.6" y="43.2" width="46.8" height="36.1" rx="6.25" fill={`url(#${crust})`} />
        <Rect x="31.4" y="48.8" width="37.2" height="25.6" rx="3.9" fill={colors.brandCrumb} />

        {/* Fenda do cofrinho */}
        <Rect x="39.3" y="39.8" width="21.4" height="3.2" rx="1.6" fill={colors.background} />

        {/* Moeda entrando */}
        <G clipPath={`url(#${coinClip})`}>
          <Circle cx="50" cy="31.4" r="10.9" fill={colors.primaryDark} />
          <Circle cx="50" cy="31.4" r="9.4" fill={colors.primary} />
          <Circle cx="50" cy="31.4" r="7" fill={colors.primaryLight} />
          <Circle cx="50" cy="31.4" r="5.7" fill={colors.primary} />
        </G>
      </Svg>

      {showWordmark && (
        <View style={styles.textContainer}>
          <Text style={[styles.wordmarkTitle, wordmarkStyle]}>
            Pão <Text style={styles.wordmarkAccent}>Duro</Text>
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  textContainer: {
    marginLeft: 8,
  },
  wordmarkTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  wordmarkAccent: {
    color: colors.brand,
    fontWeight: '800',
  },
});

export default AppLogo;
