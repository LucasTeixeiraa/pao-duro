import React from 'react';
import { View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { withAlpha } from '../../theme/colors';
import { layout } from '../../theme/spacing';
import { analysisStyles as styles } from './analysisStyles';

/** Ícone da categoria num quadrado com a cor dela. */
export const CategoryBubble: React.FC<{ icon: string; color: string }> = ({ icon, color }) => (
  <View style={[styles.bubble, { backgroundColor: withAlpha(color, 0.16) }]}>
    <MaterialIcons name={icon as React.ComponentProps<typeof MaterialIcons>['name']} size={layout.iconMd} color={color} />
  </View>
);
