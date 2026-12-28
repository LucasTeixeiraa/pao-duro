/** Cópia automática do banco antes de uma atualização: quando fazer, quantas guardar e como voltar. */
import { exportDatabaseToBackupJSON } from '../backupRestore';
import { bootstrapDatabase } from '../bootstrap';
import { migrations } from '../migrations';
import { KEEP_COPIES, listCopies, pendingUpdateFrom, registerCopy, restoreFromCopy } from '../preUpdateCopy';
import { createBootstrappedDatabase, createTestDatabase, insertCategory } from './support/sqliteSimulator';

const LATEST = Math.max(...migrations.map((m) => m.version));

describe('pendingUpdateFrom', () => {
  it('banco que ainda não existe não precisa de cópia', async () => {
    expect(await pendingUpdateFrom(createTestDatabase())).toBeNull();
  });

  it('banco já atualizado não precisa de cópia', async () => {
    expect(await pendingUpdateFrom(await createBootstrappedDatabase())).toBeNull();
  });

  it('banco de versão anterior pede a cópia e diz de qual versão veio', async () => {
    const db = await createBootstrappedDatabase();
    await db.runAsync('DELETE FROM migrations WHERE version = ?', [LATEST]);
    expect(await pendingUpdateFrom(db)).toBe(LATEST - 1);
  });
});

describe('registro das cópias', () => {
  it('guarda as mais novas e devolve as que podem ser apagadas', async () => {
    const db = await createBootstrappedDatabase();
    for (let i = 1; i <= KEEP_COPIES; i++) {
      expect(await registerCopy(db, { name: `copia-${i}.db`, fromVersion: 20 + i, createdAt: i })).toEqual([]);
    }
    const dropped = await registerCopy(db, { name: 'copia-nova.db', fromVersion: 30, createdAt: 99 });
    expect(dropped).toEqual(['copia-1.db']);
    const kept = await listCopies(db);
    expect(kept).toHaveLength(KEEP_COPIES);
    expect(kept[0]).toEqual({ name: 'copia-nova.db', fromVersion: 30, createdAt: 99 });
  });

  it('é do aparelho: não vai no arquivo de backup', async () => {
    const db = await createBootstrappedDatabase();
    await registerCopy(db, { name: 'copia.db', fromVersion: 21, createdAt: 1 });
    expect(await exportDatabaseToBackupJSON(db)).not.toContain('copia.db');
  });

  it('registro ilegível não derruba o app', async () => {
    const db = await createBootstrappedDatabase();
    await db.runAsync("INSERT INTO app_settings (key, value) VALUES ('pre_update_copies', '{quebrado')");
    expect(await listCopies(db)).toEqual([]);
  });
});

describe('restoreFromCopy', () => {
  it('traz de volta os dados da cópia e mantém o pareamento e a lista de cópias', async () => {
    const copy = createTestDatabase();
    await bootstrapDatabase(copy);
    await insertCategory(copy, 'cat-antes', 'Antes da atualização');

    const main = await createBootstrappedDatabase();
    await insertCategory(main, 'cat-depois', 'Depois da atualização');
    await main.runAsync("INSERT INTO app_settings (key, value) VALUES ('couple_secret_key', 'chave')");
    await registerCopy(main, { name: 'copia.db', fromVersion: 21, createdAt: 1 });

    await restoreFromCopy(main, copy);

    const ids = (await main.getAllAsync<{ id: string }>("SELECT id FROM categories WHERE id LIKE 'cat-antes' OR id LIKE 'cat-depois'")).map((r) => r.id);
    expect(ids).toEqual(['cat-antes']);
    expect(await main.getFirstAsync("SELECT value FROM app_settings WHERE key = 'couple_secret_key'")).toEqual({ value: 'chave' });
    expect(await listCopies(main)).toHaveLength(1);
  });
});
