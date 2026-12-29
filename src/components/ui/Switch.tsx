import React from 'react';
import { Switch as NativeSwitch, SwitchProps } from 'react-native';
import { isWeb } from '../../constants/platform';

/** Interruptor. No navegador, a bolinha ligada tem uma cor à parte, que ignora `thumbColor`. */
export const Switch: React.FC<SwitchProps> = (props) => (
  <NativeSwitch {...props} {...(isWeb && { activeThumbColor: props.thumbColor })} />
);
