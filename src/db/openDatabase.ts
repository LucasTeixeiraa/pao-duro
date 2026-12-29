import * as SQLite from 'expo-sqlite';

/** Abre o banco do app. Na web há espera e nova tentativa (`openDatabase.web.ts`). */
export const openAppDatabase = (name: string): Promise<SQLite.SQLiteDatabase> => SQLite.openDatabaseAsync(name);
