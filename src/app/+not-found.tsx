import React from 'react';
import { Redirect } from 'expo-router';

/** Um link antigo ou digitado errado volta ao Início, em vez da tela de erro em inglês do Expo Router. */
export default function NotFoundScreen() {
  return <Redirect href="/dashboard" />;
}
