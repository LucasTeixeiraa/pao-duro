import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useDatabase } from '../db/DatabaseContext';
import { takeOverTab, useOpenElsewhere } from '../db/tabLock';
import { colors } from '../theme/colors';
import { EmptyState } from './ui';

/**
 * Só monta o app depois que o banco abriu (schema, seed e migrações).
 * Sem isso as telas aparecem vazias e qualquer gravação falha com "Database não inicializado".
 */
export const DatabaseGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isReady, error, retry } = useDatabase();
  const openElsewhere = useOpenElsewhere();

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
      ) : openElsewhere ? (
        <EmptyState
          icon="browsers-outline"
          title="O Pão Duro está aberto em outra aba"
          description="Para proteger seus dados, ele funciona em uma aba por vez. Ao usar aqui, a outra é pausada, e o que não foi salvo nela se perde."
          actionLabel="Usar aqui"
          onAction={takeOverTab}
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
