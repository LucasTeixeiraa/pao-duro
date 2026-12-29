import React from 'react';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { AppLogo } from '../ui';

/** Logo no cabeçalho das abas. No computador ele já está na navegação lateral. */
export const HeaderLogo: React.FC = () => (useBreakpoint() === 'expanded' ? null : <AppLogo size={32} />);
