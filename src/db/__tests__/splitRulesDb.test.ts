import { exportDatabaseToBackupJSON, replaceDatabaseDataFromBackup } from '../backupRestore';
import * as v14 from '../migrations/v14_couple_split_rules';
import { CategoryRepository } from '../repositories/CategoryRepository';
import { SplitRuleRepository } from '../repositories/SplitRuleRepository';
import { createBootstrappedDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

let db: TestDatabase;

beforeEach(async () => {
  db = await createBootstrappedDatabase();
  await insertCategory(db, 'cat-mercado', 'Mercado', ['Supermercado', 'Feira']);
  await insertCategory(db, 'cat-compras', 'Compras', ['supermercado', 'Farmácia']);
});

describe('migration v14 (couple_split_rules)', () => {
  it('cria a tabela e é idempotente', async () => {
    await v14.up(db);
    await v14.up(db);
    const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(couple_split_rules)');
    expect(cols.map((c) => c.name)).toEqual(
      expect.arrayContaining(['id', 'category_id', 'subcategory', 'mode', 'my_pct'])
    );
  });
});

describe('SplitRuleRepository', () => {
  it('uma regra por escopo: salvar de novo atualiza em vez de duplicar', async () => {
    await SplitRuleRepository.upsert(db, { categoryId: 'cat-mercado', subcategory: '', mode: 'proportional', myPct: null });
    await SplitRuleRepository.upsert(db, { categoryId: 'cat-mercado', subcategory: '', mode: 'fixed', myPct: 40 });
    const rules = await SplitRuleRepository.getAll(db);
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({ categoryId: 'cat-mercado', subcategory: '', mode: 'fixed', myPct: 40 });
  });

  it('modo proporcional não guarda percentual; fixo guarda com 2 casas', async () => {
    const prop = await SplitRuleRepository.upsert(db, { categoryId: 'cat-mercado', subcategory: 'Feira', mode: 'proportional', myPct: 70 });
    const fixed = await SplitRuleRepository.upsert(db, { categoryId: 'cat-compras', subcategory: '', mode: 'fixed', myPct: 33.33333 });
    expect(prop.myPct).toBeNull();
    expect(fixed.myPct).toBe(33.33);
  });

  it('remove por id', async () => {
    const r = await SplitRuleRepository.upsert(db, { categoryId: 'cat-mercado', subcategory: '', mode: 'proportional', myPct: null });
    await SplitRuleRepository.remove(db, r.id);
    expect(await SplitRuleRepository.getAll(db)).toHaveLength(0);
  });
});

describe('compatibilidade com categorias', () => {
  it('mesclar leva as regras da origem para o destino, sem duplicar escopo', async () => {
    await SplitRuleRepository.upsert(db, { categoryId: 'cat-compras', subcategory: '', mode: 'fixed', myPct: 30 });
    await SplitRuleRepository.upsert(db, { categoryId: 'cat-compras', subcategory: 'Farmácia', mode: 'fixed', myPct: 20 });
    // grafia diferente ("supermercado") adota a do destino
    await SplitRuleRepository.upsert(db, { categoryId: 'cat-compras', subcategory: 'supermercado', mode: 'fixed', myPct: 10 });
    await SplitRuleRepository.upsert(db, { categoryId: 'cat-mercado', subcategory: '', mode: 'proportional', myPct: null });

    await CategoryRepository.merge(db, 'cat-compras', 'cat-mercado');

    const rules = (await SplitRuleRepository.getAll(db))
      .map((r) => `${r.categoryId}|${r.subcategory}|${r.mode}|${r.myPct}`)
      .sort();
    expect(rules).toEqual(
      [
      'cat-mercado||proportional|null', // a do destino vence
      'cat-mercado|Farmácia|fixed|20',
      'cat-mercado|Supermercado|fixed|10',
      ].sort()
    );
  });

  it('renomear subcategoria leva a regra junto', async () => {
    await SplitRuleRepository.upsert(db, { categoryId: 'cat-mercado', subcategory: 'Feira', mode: 'fixed', myPct: 50 });
    const [cat] = (await CategoryRepository.getAll(db)).filter((c) => c.id === 'cat-mercado');
    await CategoryRepository.update(
      db,
      { ...cat, subcategories: ['Supermercado', 'Hortifruti'] },
      [{ from: 'Feira', to: 'Hortifruti' }]
    );
    const [rule] = await SplitRuleRepository.getAll(db);
    expect(rule.subcategory).toBe('Hortifruti');
  });
});

describe('backup', () => {
  it('exporta e restaura as regras; backup antigo sem regras não quebra', async () => {
    await SplitRuleRepository.upsert(db, { categoryId: 'cat-mercado', subcategory: '', mode: 'fixed', myPct: 60 });
    const json = await exportDatabaseToBackupJSON(db);
    const data = JSON.parse(json);
    expect(data.coupleSplitRules).toHaveLength(1);

    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, data));
    expect(await SplitRuleRepository.getAll(db)).toHaveLength(1);

    delete data.coupleSplitRules;
    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, data));
    expect(await SplitRuleRepository.getAll(db)).toHaveLength(0);
  });

  it('regra de categoria que não veio no backup é descartada', async () => {
    const data = JSON.parse(await exportDatabaseToBackupJSON(db));
    data.coupleSplitRules = [
      { id: 'r1', categoryId: 'cat-nao-existe', subcategory: '', mode: 'proportional', myPct: null },
    ];
    await db.withTransactionAsync(() => replaceDatabaseDataFromBackup(db, data));
    expect(await SplitRuleRepository.getAll(db)).toHaveLength(0);
  });
});
