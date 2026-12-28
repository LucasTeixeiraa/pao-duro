import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { toQR } from 'toqr';
import { colors } from '../../theme/colors';
import { radius } from '../../theme/spacing';

/** Desenho do QR em um só caminho SVG: um retângulo por sequência de módulos escuros na linha. */
export function qrPath(value: string): { size: number; path: string } {
  const modules = toQR(value);
  const size = Math.sqrt(modules.length);
  let path = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!modules[y * size + x]) continue;
      let end = x;
      while (end < size && modules[y * size + end]) end++;
      path += `M${x} ${y}h${end - x}v1h-${end - x}z`;
      x = end;
    }
  }
  return { size, path };
}

/** QR Code do convite: escuro no claro e com 4 módulos de margem, como os leitores pedem. */
export const InviteQrCode: React.FC<{ value: string; side?: number }> = ({ value, side = 240 }) => {
  const { size, path } = useMemo(() => qrPath(value), [value]);
  return (
    <View style={styles.frame} accessibilityRole="image" accessibilityLabel="QR Code do convite">
      <Svg width={side} height={side} viewBox={`-4 -4 ${size + 8} ${size + 8}`}>
        <Path d={path} fill={colors.qrDark} />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'center',
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.qrLight,
  },
});
