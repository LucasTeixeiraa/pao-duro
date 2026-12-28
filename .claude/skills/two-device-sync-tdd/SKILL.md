---
name: two-device-sync-tdd
description: Padrão obrigatório de TDD com dois aparelhos simulados (Celular A e Celular B) em node:sqlite para qualquer mudança na sincronização E2EE do casal, no backup/restauração ou no reset do banco. Use antes de tocar em coupleSyncService, backupRestore, resetToDefaults, seedEssentials ou no payload do sync.
---

# TDD com dois aparelhos (sync do casal, backup e reset)

Nasceu da auditoria de 2026-11-25. Os bugs P1 de sync e reset só aparecem quando **dois bancos independentes** trocam dados. Um teste com um banco só passa e esconde a divergência. E um teste que passa no Node pode falhar no aparelho: o Hermes não tem Web Crypto, por isso a cifra tem um arquivo `.native.ts`. Mudou `coupleCrypto`? Confira também no emulador, importando um arquivo cifrado. Vale a regra do CLAUDE.md: **Red → Green → Refactor**, e o teste falha antes da correção.

## Quando usar

- `src/services/coupleSyncService.ts`: `buildLocalSyncPayload`, `mergePartnerPayload`, `syncNow`, o envelope e o formato do payload.
- `src/db/backupRestore.ts`, `seedEssentials` / `createSchema` (`src/db/schema.ts`) e `src/db/bootstrap.ts`.
- `resetToDefaults` (hoje em `FinancialContext.tsx`) e qualquer limpeza em massa do banco.
- `ClosureRepository.mergeFromPartnerWithinTransaction` e as tabelas que viajam no sync (`transactions` compartilhadas, `closures`, renda do parceiro em `couple_settlements`).

## Montagem: dois aparelhos

Use o simulador real (`src/db/__tests__/support/sqliteSimulator.ts`). Cada aparelho é um `createBootstrappedDatabase()` próprio, sem banco compartilhado. O "Drive" é um `Map` em memória e o envelope passa pelo **AES-GCM de verdade** (`encryptPayload` / `decryptEnvelope` usam a Web Crypto do Node 22).

```ts
// src/db/__tests__/coupleSyncTwoDevices.test.ts
import { CoupleSyncService } from '../../services/coupleSyncService';
import { createBootstrappedDatabase, insertCategory, TestDatabase } from './support/sqliteSimulator';

type Drive = Map<string, string>; // nome do arquivo -> envelope JSON

async function pair(db: TestDatabase, role: 'userA' | 'userB', key: string) {
  for (const [k, v] of [
    ['couple_sync_folder_id', 'folder'],
    ['couple_device_role', role],
    ['couple_partner_name', role === 'userA' ? 'B' : 'A'],
    ['couple_secret_key', key],
  ]) await db.runAsync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [k, v]);
}

/** Liga o Drive falso: upload grava no Map, download lê (null = arquivo ainda não existe). */
function useFakeDrive(drive: Drive) {
  jest.spyOn(CoupleSyncService, 'uploadEncryptedFile').mockImplementation(async (_t, _f, name, json) => {
    drive.set(name, json);
  });
  jest.spyOn(CoupleSyncService, 'downloadEncryptedFile').mockImplementation(async (_t, _f, name) =>
    drive.get(name) ?? null
  );
}

let A: TestDatabase, B: TestDatabase, drive: Drive;
beforeEach(async () => {
  [A, B] = [await createBootstrappedDatabase(), await createBootstrappedDatabase()];
  // chave AES-256 gerada pelo mesmo caminho do pareamento real
  const key = CoupleSyncService.generateSecretKey();
  await pair(A, 'userA', key);
  await pair(B, 'userB', key);
  for (const db of [A, B]) await insertCategory(db, 'cat-mercado', 'Mercado');
  drive = new Map();
  useFakeDrive(drive);
});
afterEach(() => jest.restoreAllMocks());

/** Uma rodada completa: A envia, B envia e recebe, A recebe. */
async function syncRound() {
  await CoupleSyncService.syncNow(A, 'token');
  await CoupleSyncService.syncNow(B, 'token');
  await CoupleSyncService.syncNow(A, 'token');
}
```

Regras da montagem:

- **Nunca** reaproveite o mesmo banco para A e B, nem copie linhas à mão entre eles. Tudo passa por `syncNow` ou por `buildLocalSyncPayload` → envelope → `mergePartnerPayload`.
- Asserções olham **os dois lados** e o estado final depois de mais de uma rodada (`syncRound()` duas vezes): o resultado tem de ser idempotente.
- Os lançamentos são criados por `TransactionRepository.insert` (passam pelo `normalizeForWrite`), nunca por INSERT cru. Assim valem as regras de domínio de verdade.
- Se a função ainda vive dentro de um hook (ex.: `resetToDefaults`), primeiro extraia uma função pura `(db) => Promise<void>` para `src/db/` e faça o hook só chamá-la. Hook do React não se testa aqui.

## Casos obrigatórios

Cada item vira um `it(...)`. Uma mudança só pode remover um caso com justificativa escrita no PR.

### 1. Propagação sem duplicar nem ressuscitar (A → B e B → A)

- [ ] **Inserção:** uma despesa dividida criada em A aparece **uma vez** em B após `syncRound()`; uma segunda rodada não duplica. Repetir no sentido B → A.
- [ ] **Edição:** A muda valor, título ou data (`updated_at` maior); B recebe a versão nova. Com edições nos dois lados, vence o `updated_at` mais recente e o perdedor não volta na rodada seguinte.
- [ ] **Exclusão:** A exclui; o payload leva o tombstone (`isDeleted: true`) e B remove o item. Depois de mais rodadas o item **não ressuscita** (B não pode reenviá-lo como novo para A).
- [ ] **Item travado por fechamento confirmado:** edição ou exclusão remota respeita a trava (`editLock`) ou registra divergência, nunca altera em silêncio um lote acertado.

### 2. Fidelidade dos campos

- [ ] **Pesos customizados:** `custom_my_weight_pct` / `custom_partner_weight_pct` (divisão manual ou regra fixa do item 22) chegam espelhados em B (meu 70 → parceiro 70 do outro lado). O `computeSettlementPreview` dá o **mesmo líquido** nos dois aparelhos, com sinal invertido.
- [ ] **Tipo de despesa:** uma `despesa_fixa` em A continua `despesa_fixa` em B, sem cair à força em `despesa_variavel`.
- [ ] **`paidBy`:** item com `paidBy='partner'` em A vira `paidBy='me'` em B e vice-versa. Um item que **não** foi pago pelo aparelho local não debita a conta padrão da categoria nele: o `accounts.balance` local não muda.
- [ ] **Renda do parceiro:** a atualização da renda chega também a meses que não estão em `'open'`, ou a regra escolhida (ex.: só meses sem fechamento confirmado) fica explícita no teste.
- [ ] **Saldos:** nenhuma rodada de merge altera `accounts.balance` além do que o próprio aparelho lançou (saldos são desnormalizados).

### 3. Falha real × "parceiro ainda não enviou"

Para cada cenário, verifique `pending_couple_sync` e `last_couple_sync_date` **antes e depois**:

- [ ] **Arquivo do parceiro inexistente** (primeira sincronização): é sucesso. Limpa a pendência, grava a data e `mergedCount = 0`.
- [ ] **Erro de rede ou HTTP** (download lança exceção ou responde não-OK que não seja "não encontrado"): `syncNow` **rejeita**, `pending_couple_sync` continua `'1'` e `last_couple_sync_date` não muda. Atenção: hoje `downloadEncryptedFile` devolve `null` para qualquer resposta não-OK, então a correção precisa distinguir 404/lista vazia de erro.
- [ ] **JSON corrompido** no arquivo do parceiro: rejeita e mantém a pendência.
- [ ] **Chave errada** (B pareado com outra chave): o decrypt falha, `syncNow` rejeita, a pendência fica e nenhum dado é gravado.
- [ ] **Falha no meio do merge:** nada é aplicado pela metade (o merge roda em `withTransactionAsync`), e o banco de B fica igual ao de antes da rodada.

### 4. Reset e backup

- [ ] **`resetToDefaults` em transação única:** um erro forçado no meio (ex.: `jest.spyOn` de um `bulkInsert` lançando) deixa o banco **exatamente como antes**.
- [ ] Depois do reset existem as categorias técnicas `cat-transferencia`, `cat-ajuste` e `cat-fatura` (via `seedEssentials`), além das tags padrão.
- [ ] O reset limpa `couple_goals`, `couple_split_rules` e `closures`, sem deixar órfãos, e uma transferência ou um ajuste de saldo feitos logo depois gravam com categoria existente.
- [ ] **Backup entre aparelhos:** exportar de A (`exportDatabaseToBackupJSON`) e restaurar em B (`replaceDatabaseDataFromBackup`) preserva os campos do item 2. O JSON não contém `couple_secret_key` nem `gdrive_access_token`, e B mantém as próprias configurações `DEVICE_ONLY`.

## Ciclo

1. Escreva o caso e veja-o **falhar** pelo motivo certo (Red).
2. Corrija o mínimo (Green). Mudou o formato do payload? Suba a versão do envelope e mantenha a leitura do formato anterior, porque um parceiro com APK antigo continua mandando a anterior (hoje o payload é a **v5**: modo da casa, orçamento da casa, `houseFunding` e chave Pix).
3. Refatore com a suíte verde. Rode tudo no WSL:

```bash
NODE="/mnt/c/Program Files/nodejs/node.exe"
"$NODE" node_modules/jest/bin/jest.js src/db/__tests__
"$NODE" node_modules/typescript/bin/tsc --noEmit
"$NODE" node_modules/eslint/bin/eslint.js src
```

## Proibido

- Relaxar uma asserção para o teste passar.
- `catch {}` vazio no caminho do sync: trate só o caso esperado ("arquivo não existe") e propague o resto.
- Testar o merge chamando um repositório direto, sem passar pelo envelope criptografado, quando o caso é de payload.
