import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { SQLiteDatabase } from 'expo-sqlite';
import { initDatabase } from './database';

export interface DatabaseContextData {
  db: SQLiteDatabase | null;
  isReady: boolean;
  error: Error | null;
  /** Tenta abrir o banco de novo depois de uma falha. */
  retry: () => void;
}

const DatabaseContext = createContext<DatabaseContextData>({
  db: null,
  isReady: false,
  error: null,
  retry: () => {},
});

export const DatabaseProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [db, setDb] = useState<SQLiteDatabase | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let isMounted = true;

    const bootstrap = async () => {
      try {
        const database = await initDatabase();
        if (isMounted) {
          setDb(database);
          setIsReady(true);
        }
      } catch (err) {
        console.error('Erro ao inicializar o banco de dados SQLite:', err);
        if (isMounted) {
          setError(
            err instanceof Error ? err : new Error('Falha na inicialização do banco SQLite')
          );
        }
      }
    };

    void bootstrap();

    return () => {
      isMounted = false;
    };
  }, [attempt]);

  return (
    <DatabaseContext.Provider value={{ db, isReady, error, retry }}>
      {children}
    </DatabaseContext.Provider>
  );
};

export const useDatabase = (): DatabaseContextData => {
  const context = useContext(DatabaseContext);
  if (!context) {
    throw new Error('useDatabase deve ser utilizado dentro de um DatabaseProvider');
  }
  return context;
};
