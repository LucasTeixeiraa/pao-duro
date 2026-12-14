import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useDatabase } from '../db/DatabaseContext';
import { colors } from '../theme/colors';
import { EmptyState } from './ui';

/**
 * Só monta o app depois que o banco abriu (schema, seed e migrações).
 * Sem isso as telas aparecem vazias e qualquer gravação falha com "Database não inicializado".
 */
export const DatabaseGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isReady, error, retry } = useDatabase();

  if (isReady) return <>{children}</>;

  return (
    <View style={styles.container}>
      {error ? (
        <EmptyState
          variant="error"
          title="Não foi possível abrir seus dados"
          description={error.message}
          actionLabel="Tentar novamente"
          onAction={retry}
        />
      ) : (
        <EmptyState
          variant="loading"
          title="Preparando seus dados"
          description="Na primeira abertura isso pode levar alguns segundos."
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.background,
  },
});
