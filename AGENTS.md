# AGENTS.md — contexto para agentes de código (Pão Duro)

Leia este arquivo antes de mexer no projeto. Ele vale para qualquer assistente: Claude Code, Codex, Cursor, Copilot, Gemini etc. A visão geral para humanos está no `README.md`.

- `PROJECT-STATE.md`: retrato detalhado de telas, schema, tokens de design e histórico.
- `BACKLOG.md`: especificações de features aprovadas e ainda não feitas.
- `.claude/skills/`: playbooks em Markdown que qualquer agente pode ler (regras de domínio, TDD do sync, build local, testes no aparelho e auditorias).

## O app em uma frase

**Pão Duro** (pacote npm `equilibra`, slug `budgetControl`) é um app Android *local-first* de finanças pessoais e a dois. Todos os dados ficam num SQLite no aparelho; a nuvem só entra como backup opcional no Google Drive e para o sync criptografado do casal.

- **Stack:** Expo SDK 58, React 19.3, React Native 0.88, Expo Router (`src/app/`), `expo-sqlite` (WAL + foreign keys), Jest.
- **Idioma:** textos de interface e comentários de código sempre em **português (pt-BR)**.
- **CNG (Continuous Native Generation):** `android/` e `ios/` são gerados e ficam no `.gitignore`.
  - Nunca os edite à mão.
  - Comportamento nativo vai em `app.json`, em config plugins (`plugins/`) ou em Expo Modules locais (`modules/`).
  - Pacotes entram com `npx expo install`.

## Comandos

Requer Node 22.5+, porque os testes de banco usam `node:sqlite`.

```bash
npm ci                  # instala dependências
npx expo start          # dev server (precisa de um development build ou do Expo Go)
npx tsc --noEmit        # typecheck
npx expo lint           # lint
npm test                # Jest: domínio puro + banco real em node:sqlite
npm run build:web       # versão web em dist/
maestro test -e APP_ID=<pacote> .maestro/   # E2E no aparelho (skill maestro-e2e)
npx eas-cli@latest build --profile preview -p android   # APK (perfis em eas.json)
```

## Roteiro para executar o projeto do zero

Siga na ordem. Cada passo diz como saber que deu certo.

1. **Ambiente:** Node 22.5+, JDK 17 ou 21, Android SDK com um emulador (ou celular com depuração USB) visível em `adb devices`.
   - No WSL sem Node Linux, chame o `node.exe` do Windows direto nos binários de `node_modules` (veja a skill `wsl-expo-verify`).
2. **Dependências:** `npm ci`. Nunca `npm install` para "consertar" versões; pacote novo entra com `npx expo install <pacote>`.
3. **Verificação estática e testes:** `npx tsc --noEmit`, `npx expo lint` e `npm test`. Os três têm de passar antes de qualquer outra coisa. São os mesmos do CI (`.github/workflows/ci.yml`), que também gera a versão web.
4. **Rodar no aparelho:** `npx expo run:android` compila o *development build* e instala. Depois, `npx expo start` basta para recarregar o JS. O app não roda no Expo Go.
   - Abrir uma tela direto: `adb shell am start -a android.intent.action.VIEW -d "budgetcontrol:///<rota>" <android.package>`. Rotas: `dashboard`, `transactions`, `cards`, `goals`, `calendar`, `settings`; o Lançar é a raiz (`budgetcontrol:///`).
   - Conferir visualmente: `adb exec-out screencap -p > tela.png` (skill `adb-visual-test`) e `adb logcat -s ReactNativeJS:E AndroidRuntime:E` sem erros.
5. **E2E:** `maestro test -e APP_ID=<android.package> .maestro/` (skill `maestro-e2e`). Nunca use `clearState` num aparelho com dados reais.
6. **APK release:**
   - **Nuvem:** `npx eas-cli@latest build --profile preview -p android`.
   - **Local, sem cota do EAS:** skill `local-android-apk-build`. Ela gera o APK pelo Gradle e reassina com a chave do EAS, para instalar por cima do app que já está no celular.
7. **Publicar uma versão:**
   1. suba `expo.version` e `android.versionCode` no `app.json` num PR próprio;
   2. depois do merge, gere o APK a partir da `main`;
   3. crie a release com o APK e o SHA-256: `gh release create vX.Y.Z paoduro-vX.Y.Z.apk --title "Pão Duro vX.Y.Z" --notes-file notas.md`.
8. **Publicar a versão web** (números próprios, separados do APK):
   1. suba `src/constants/webVersion.ts` e escreva no `CHANGELOG-WEB.md`, num PR próprio;
   2. depois do merge, na `main`: `gh release create web-vX.Y.Z --latest=false --title "Pão Duro web vX.Y.Z" --notes-file notas.md`. A tag dispara o `deploy-web.yml`, que testa, gera e publica em <https://lucasteixeiraa.github.io/pao-duro/>. O `--latest=false` mantém o APK como "última versão";
   3. abra o endereço e confira Ajustes › rodapé. Quem já usa recebe o aviso "Versão nova disponível".

Dados reais nunca entram neste repositório: para testar com volume, restaure um backup em Ajustes › Backup e restauração, no aparelho.

## Mapa da arquitetura

**Bootstrap** (`src/app/_layout.tsx`): `GestureHandlerRootView → DatabaseProvider → FinancialProvider → Stack`.

- O `DatabaseProvider` (`src/db/DatabaseContext.tsx`) aguarda `initDatabase()` (`src/db/database.ts`). Ele abre `budgetcontrol.db`, liga WAL e foreign keys, cria o schema e roda as migrations pendentes.
- Antes de aplicar uma migration, guarda uma cópia do banco no aparelho (`src/db/preUpdateCopy.ts`; as 2 últimas). Voltar a ela: Ajustes › Backup e restauração › Restaurar.
- Um banco novo é semeado a partir de `src/data/initialUserBackup.json`, que tem categorias e formas de pagamento genéricas e zero lançamentos.
- Um banco ainda na v7 é atualizado no lugar; qualquer versão mais antiga é recriada.

**Schema** (`src/db/schema.ts`): fonte única de tabelas, índices e triggers, com baseline v8.

- `seedEssentials()` preenche só o que falta: categorias técnicas, tags padrão e, se não houver nenhuma, as formas de pagamento padrão.
- As contas padrão (Conta Corrente, Reserva / Poupança, Vale, Dinheiro) só são criadas **se a tabela de contas estiver vazia**.
- Roda também depois de toda restauração de backup.

**Migrations** (`src/db/migrations/`): só para mudanças posteriores ao baseline.

- Cada arquivo exporta `version` (maior que 8) e `up(db)` e é registrado no array de `index.ts`.
- A mesma mudança também entra em `schema.ts` (para instalações novas) e em `backupRestore.ts` (exportar e restaurar).
- Nunca edite uma migration que já foi distribuída, e nunca apague tabela ou coluna: atualizar só acrescenta.
- `upgradeFromRelease.test.ts` prova que o banco de cada versão publicada (v2.2.0, v3.0.0, v3.1.0) sobe sem perder nem mudar uma linha. Ao publicar uma versão que muda o banco, congele uma fixture nova e acrescente em `RELEASES`.

**Acesso a dados**: SQL assíncrono cru (`runAsync`, `getAllAsync`, `getFirstAsync`, `withTransactionAsync`) por repositórios tipados em `src/db/repositories/`, exportados por `index.ts`.

**Estado**: `src/context/FinancialContext.tsx` expõe `useFinancial()`.

- A lógica fica em hooks de domínio em `src/context/domains/`: lançamentos, contas e caixinhas, cartões e faturas, categorias e fixas, gastos em comum, viagens e eventos.
- As telas consomem só `useFinancial()`. Mantenha a forma dele compatível.

**Telas** (`src/app/`):

- Abas: Início (`dashboard`), Extrato (`transactions`), Lançar (`index`), Carteira (`cards`) e Planejar (`goals`).
- Pilha: primeiro uso (`welcome`), ajustes, categorias, calendário, importação de extrato, avisos do banco, fechamento do mês, regras de divisão, revisão da semana (`weekly-review`), viagens e eventos (`events/`) e simulador de parcelamento (`installment-simulator`). Um endereço que não existe volta ao Início (`+not-found.tsx`).
- Cabeçalhos: nas abas, `TopHudHeader` (nuvem com o estado do backup, olho e Ajustes); na pilha, `ScreenHeader`. Cada ferramenta tem um lugar só, em Ajustes, que aceita `?open=fixed|payment|backup|house|pairing|widgets`.

**Serviços** (`src/services/`):

- backup no Google Drive (escopo `drive.file`, numa pasta visível);
- sync do casal com AES-256-GCM (um arquivo criptografado por pessoa, para evitar conflito de escrita). O motor JS do aparelho **não tem Web Crypto**: a cifra vem de `coupleCrypto.native.ts` (`expo-crypto`); `coupleCrypto.ts` (Web Crypto) serve aos testes, no mesmo formato;
- notificações, recibos e relatório mensal.

### Versão web

O mesmo código roda no navegador (`npm run build:web`), para quem usa iPhone. É um app independente: os dados ficam no navegador, sem Drive e sem servidor.

- **Arquivo por plataforma:** o que depende de API nativa tem um par `.web.ts(x)` com a mesma forma (`export const x: typeof Native.x`). O Metro escolhe sozinho. `isWeb` (`src/constants/platform.ts`) serve só para **esconder** da interface o que não existe lá: Drive, avisos do banco, voz, câmera, comprovante, digital, lembretes e widgets.
- **Arquivos** entram e saem por `src/services/fileTransfer`; texto compartilhado, por `shareText`; o relatório, por `printReport`. Não chame `expo-file-system`, `expo-sharing` ou `expo-print` direto numa tela.
- **`Alert.alert` funciona nos dois:** na web, quem desenha é o `AlertHost.web.tsx`.
- **Banco:** `expo-sqlite` em WebAssembly, num worker, com os arquivos no armazenamento do navegador (OPFS). Só a API **assíncrona** funciona (a síncrona exige cabeçalhos que o GitHub Pages não envia). Cabem 6 arquivos: o banco, o diário e até 4 cópias.
- **Uma aba por vez** (`src/db/tabLock.web.ts`): o navegador trava os arquivos do banco. A segunda aba espera ou toma a vez com "Usar aqui".
- **Endereço numa subpasta:** `PAODURO_WEB_BASE=/pao-duro` liga o `baseUrl` pelo `app.config.js`, só no build web.
- **Instalável e sem internet:** o `scripts/finish-web.mjs` roda depois do `expo export` (os dois juntos em `npm run build:web`). Ele escreve o service worker (`scripts/web/sw.js`), a política de segurança (só o próprio site; nada de script na página), as etiquetas do iPhone e o `404.html`. O servidor de desenvolvimento não tem nada disso.
  - A versão nova baixa sozinha e só entra quando a pessoa toca em "Atualizar" (`UpdateToast`).
  - Instalação, proteção dos dados e atualização: `src/services/webApp.web.ts`, consumido por `useWebApp`.
  - Aviso de baixar o backup: regra em `src/domain/home/backupReminder.ts`; o que conta como mudança, em `src/db/fileBackupMark.ts`. Tabela nova com dados da pessoa entra lá.
- **Ícones:** importe a família direto (`@expo/vector-icons/Ionicons`). Pelo pacote inteiro, vão todas as fontes.
- **Larguras** (`src/theme/breakpoints.ts`, `useBreakpoint`): valem em todas as plataformas, não só na web.
  - até 599: o layout do celular, que não muda;
  - de 600 a 1023: conteúdo centralizado e folhas como diálogo;
  - de 1024 em diante: navegação lateral (`SideNav`) e duas colunas. Uma tela de duas colunas usa `<ScreenContainer wide>` e `<Columns left right>`, que só empilha nas outras larguras.
- **SVG:** `id` de gradiente e recorte vale para a página toda. Use `useId()`.

### Onde fica cada coisa

| Assunto | Arquivo(s) |
|---|---|
| Dinheiro (centavos inteiros, regra do resto) | `src/utils/currencyMath.ts` |
| Formatação BRL, %, datas locais | `src/utils/formatters.ts` |
| Ciclo e estado de fatura de cartão | `src/utils/billing.ts` |
| Classificações que contam como gasto | `src/utils/classification.ts` |
| Regras de lançamento (normalização antes de gravar) | `src/db/repositories/TransactionRepository.ts` |
| De qual conta o dinheiro sai (forma de pagamento, categoria) | `src/domain/funding/resolveAccount.ts` |
| Divisão do casal | `src/domain/splitRules.ts`, `src/db/coupleLink.ts` |
| Fechamentos do mês | `src/domain/closures/`, `src/app/month-close.tsx` |
| Escolha de categoria (mais usadas, busca, subcategoria no mesmo passo) | `src/domain/categories/categoryChoices.ts`, `src/components/categories/CategoryPickerContent.tsx` |
| Captura de notificações (fila v18) | `src/domain/notifications/`, `NotificationInboxRepository.ts`, `modules/notification-capture/` |
| Lançamento repetido (motor único de casamento, `external_id`) | `src/domain/matching/findMatches.ts` |
| Comprovante e cupom (Compartilhar, OCR no aparelho) | `src/domain/receipts/`, `modules/receipt-import/`, `plugins/withReceiptShare.js` |
| Lançar por voz | `src/domain/voice/`, `modules/voice-input/` |
| Conciliação de extrato | `src/domain/reconciliation/`, `src/app/import.tsx` |
| Análises (onde economizar, o que mudou, ritmo, tendência, hábitos) | `src/domain/analysis/` (puro), `src/hooks/useAnalysis.ts`, `src/components/analysis/` |
| Fluxo de caixa (60 dias) | `src/domain/cashflow/` |
| Fixas detectadas, parcelas em aberto | `src/domain/commitments/` |
| Vencimento de conta fixa: lançado, ignorado, pendente | `src/utils/recurrence.ts` (regra), `src/components/fixed/` (lançar ou ignorar) |
| Tela de bloqueio (também por cima das folhas) | `src/components/ui/AppLockCover.tsx`, `src/hooks/appLockStore.ts` |
| Modo da casa (só eu, dividir, uma renda só), orçamento da casa | `src/domain/household/`, `HouseholdRepository`, `HouseBudgetRepository`, `src/components/couple/House*` |
| Viagens e eventos | `src/domain/events/`, `EventRepository`, `src/app/events/`, `src/components/events/` |
| Revisão da semana | `src/domain/review/`, `src/app/weekly-review.tsx` |
| Vale parcelar? | `src/domain/purchase/`, `src/app/installment-simulator.tsx` |
| Pix do acerto (BR Code) | `src/domain/pix/`, `src/components/couple/PixSheet.tsx` |
| Primeiro uso guiado | `src/db/firstRunSetup.ts`, `src/hooks/useFirstRun.ts`, `src/app/welcome.tsx` |
| Widgets da tela inicial | `src/domain/widgets/` (texto pronto), `src/hooks/useWidgetSync.ts`, `modules/home-widgets/` (Kotlin) |
| Aporte programado e despesas anuais (caixinhas) | `src/domain/savings/` (`scheduledContribution.ts`, `annualProvision.ts`) |
| Lembretes e avisos agendados | `src/domain/reminders/`, `src/services/notifications.ts` |
| Atalhos do ícone do app (deep links) | `plugins/withAndroidShortcuts.js`, `src/components/launch/LaunchShortcuts.tsx` |
| Teclado em formulários longos | `src/hooks/useKeyboardAwareForm.ts` |
| Tablet e computador (larguras, duas colunas, navegação lateral) | `src/theme/breakpoints.ts`, `src/components/Columns.tsx`, `src/components/navigation/` |
| Versão web instalável (instalar, backup, atualização) | `src/components/web/`, `src/services/webApp.web.ts`, `scripts/finish-web.mjs` |
| Backup/restauração | `src/db/backupRestore.ts`, `src/db/reset.ts`, `src/hooks/useBackupActions.ts`, `modules/save-file/` (tela "Salvar em") |
| Tokens de design | `src/theme/` (`colors.ts`, `typography.ts`, `spacing.ts`) |
| Primitivos de UI | `src/components/ui/` (exportados por `index.ts`) |
| Componentes por área | `src/components/{home,statement,launch,wallet,plan,couple,settings,categories,...}` |
| Lógica de tela | `src/hooks/` |

## Regras de domínio

As regras são aplicadas em `TransactionRepository`. O detalhe está em `.claude/skills/nexo-domain-rules`.

- Toda escrita passa por `normalizeForWrite`:
  - a divisão (`isShared`) só é mantida quando o casal está pareado;
  - os percentuais da divisão sempre somam 100;
  - uma transferência interna precisa de origem e destino válidos;
  - um lançamento sem conta herda a conta padrão da categoria (`categories.account_id`) ou, sem ela, a da forma de pagamento (`payment_methods.account_id`). No Lançar, a forma que a pessoa escolheu vem antes da categoria (`resolveAccount`).
- **Categorias nunca são apagadas, só inativadas** (`is_active`). `useFinancial().categories` traz só as ativas; `allCategories` inclui as inativas.
- **Ajuste de saldo** tem classificação própria (`ajuste_saldo`): valor com sinal e categoria técnica `cat-ajuste`. Nunca conta como receita nem despesa. Para somar gastos, use `isExpenseClassification`.
- **Saldos são desnormalizados** (`accounts.balance`, `savings_goals.current_amount`). Criar ou apagar um lançamento ou transferência ajusta, ou desfaz, o saldo **na mesma transação SQL**.
- **Cartão de crédito:** uma compra no crédito nunca mexe em saldo de conta; só o pagamento da fatura mexe. O cálculo de ciclo, fatura fechada ou aberta e limite usado fica todo em `billing.ts`.
- A seção "A Dois" e o seletor de divisão só aparecem quando `isSharedAccountActive`.
- **Casa com uma renda só** (`isSingleIncome`): o gasto da casa é `isShared` com `house_funding` (`house` = saiu da conta da casa, no outro aparelho; `received` = saiu do dinheiro que a pessoa recebeu) e **nunca** entra em acerto. `isPaidWithReceivedMoney` fica fora das somas de gasto, para não contar duas vezes.
- **Conta fixa ignorada** (`fixed_expense_skips`): um vencimento está resolvido se foi lançado **ou** ignorado (`isDueDateResolved`). Para "o que falta pagar", use sempre `getPendingDueDates`; `isDueDateLaunched` responde só "já foi lançada?". Não vai no sync do casal.
- **Viagem ou evento** (`transactions.event_id`): a despesa variável feita nas datas entra sozinha. Conta no mês, mas fica fora das médias, dos hábitos e do "fora do normal". Não vai no sync do casal.
- **Widgets:** o app manda o texto pronto dos próximos 14 dias; com os valores ocultos, os números nem saem do app. Mudou o que um widget mostra? Mude `widgetSnapshot.ts`, não o Kotlin. Tamanho, fundo e ajuste de cada widget: skill `android-widgets`.
- **Nada é gravado sozinho:** comprovante, cupom, voz, avisos do banco e conciliação só **preenchem** o Lançar ou uma revisão; quem confirma é a pessoa. Toda entrada nova passa por `findMatches` para avisar de lançamento repetido.
- **Caixinhas:** aporte programado e provisão anual nunca movem dinheiro sozinhos; avisam e abrem o Guardar (ou o Resgatar) preenchido. Na caixinha provisionada (`provision_fixed_id`), o valor do mês é calculado por `getProvisionPlan` e não é gravado. Caixinhas não vão no sync do casal.

## Invariantes inegociáveis

1. **Dinheiro em centavos inteiros.**
   - Toda conta e toda divisão usam `currencyMath.ts`, com a regra do resto.
   - Formatação só por `formatters.ts`.
2. **Valor na tela só via `<MoneyText>`.** Ele aplica a máscara do Modo Privacidade e `tabular-nums`. Folhas que pré-preenchem ou focam um saldo também respeitam o Modo Privacidade.
3. **Datas civis sempre locais**, com `getLocalDateISO` e `getTodayDateString` de `formatters.ts`. **Nunca** use `toISOString().slice(0, 10)`: depois das 21h no Brasil ele já devolve o dia seguinte.
4. **Ergonomia e proteção:**
   - alvos de toque de pelo menos 48dp;
   - botões financeiros (Salvar, Guardar, Transferir…) desabilitados enquanto o valor for `<= 0` e travados contra toque duplo por `useRef` (`src/utils/pressLock.ts`);
   - toda exclusão passa por `ConfirmActionModal`, nunca por `Alert.alert`.
5. **Lotes no SQLite.**
   - Importações, resets, conciliações e toda escrita de várias linhas rodam num único `withTransactionAsync`.
   - Ele **não aninha**: dentro de uma transação aberta, use `insertWithinTransaction` e `deleteWithinTransaction`.
   - Um reset termina chamando `seedEssentials`.
   - Leituras reativas assíncronas usam uma guarda de *request-ID* (veja `useStatementList`).
   - O sync nunca engole erros.
6. **TDD obrigatório (Red → Green → Refactor)** ao mexer em:
   - cálculos contábeis, patrimônio e saldos, faturas;
   - divisão e fechamentos do casal;
   - parsers (extrato, notificações);
   - migrations e backup/restauração;
   - sync E2EE.

   Os testes ficam em `src/**/__tests__/*.test.ts`. Os testes de banco rodam o schema real em `node:sqlite` via `src/db/__tests__/support/sqliteSimulator.ts`. Mudanças em sync, backup ou reset seguem `.claude/skills/two-device-sync-tdd`, com dois aparelhos simulados.
7. **UI modular.**
   - Telas em `src/app/` ficam **abaixo de 400 linhas**: formulários e folhas vão para `src/components/<área>/`, estado para `src/hooks/`.
   - Sem cores fixas no código: use os tokens de `src/theme/`.
   - Animações e gestos usam `react-native-reanimated` e `react-native-gesture-handler`, já instalados; não adicione bibliotecas de animação.

## Como adicionar uma tabela ou coluna

1. Escreva o teste antes, em `src/db/__tests__/schemaUpgrade.test.ts`: um banco na versão anterior sobe para a nova, e um banco novo já nasce certo.
2. Crie `src/db/migrations/vNN_descricao.ts` com `version = NN` e `up(db)`, e registre em `migrations/index.ts`.
3. Replique em `schema.ts` (`CREATE TABLE`/coluna) e, se precisar, no reparo de `bootstrap.ts`.
4. Exporte e restaure em `backupRestore.ts`, e cubra com teste o caso de um backup antigo sem o campo.
5. Se o dado não deve ir para o parceiro, deixe-o fora do payload do sync do casal (`coupleSyncService.ts`).

## Dados pessoais

O repositório não tem lançamentos reais. Os backups pessoais (`backup-*.json`, `paoduro-*.json`, `dados-pessoais/`) estão no `.gitignore`. **Nunca** os commite e nunca coloque nomes, e-mails ou valores reais em seeds, testes ou docs.

## Antes de concluir uma tarefa

- [ ] `npx tsc --noEmit` sem erros
- [ ] `npx expo lint` sem erros
- [ ] `npm test` verde, com teste novo se a mudança tocou no núcleo do item 6
- [ ] nenhuma tela de `src/app/` acima de 400 linhas
- [ ] mudanças de schema em: migration, `schema.ts` e `backupRestore.ts`
- [ ] `PROJECT-STATE.md` atualizado se a estrutura mudou (telas, tabelas, pastas)
